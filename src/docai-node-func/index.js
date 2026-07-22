'use strict';

const crypto = require('crypto');

const {
    DocumentProcessorServiceClient,
} = require('@google-cloud/documentai').v1;
const { BigQuery } = require('@google-cloud/bigquery');
const { Storage } = require('@google-cloud/storage');

const projectId = process.env.PROJECT_ID?.trim();
const location = process.env.LOCATION?.trim().toLowerCase();
const processorId = process.env.PROCESSOR_ID?.trim();
const bqTable = process.env.BQ_TABLE?.trim();

const REQUIRED_ENVIRONMENT_VARIABLES = Object.freeze({
    PROJECT_ID: projectId,
    LOCATION: location,
    PROCESSOR_ID: processorId,
    BQ_TABLE: bqTable,
});

/**
 * Explicit allowlist of Document AI entity types that can update
 * extracted-data fields.
 *
 * Application-managed fields such as confidence, DocName, ProcessedAt,
 * and documentId cannot be overwritten by processor output.
 */
const ENTITY_FIELD_MAP = Object.freeze({
    PatientName: 'PatientName',
    DateofBirth: 'DateofBirth',
    Gender: 'Gender',
    ContactNumber: 'ContactNumber',
    Address: 'Address',
    InsuranceProvider: 'InsuranceProvider',
    Symptoms: 'Symptoms',
    DoctorName: 'DoctorName',
    AppointmentDate: 'AppointmentDate',
});

/**
 * Writes structured logs without document content, filenames,
 * Cloud Storage paths, extracted fields, or infrastructure identifiers.
 */
function writeLog(level, eventName, details = {}) {
    const message = JSON.stringify({
        event: eventName,
        ...details,
    });

    switch (level) {
        case 'error':
            console.error(message);
            break;
        case 'warn':
            console.warn(message);
            break;
        default:
            console.log(message);
    }
}

/**
 * Supports both first-generation background events and
 * second-generation CloudEvents.
 */
function getStorageEventData(event) {
    return event?.data ?? event ?? {};
}

/**
 * Creates a deterministic, non-identifying correlation identifier.
 *
 * The object generation is included when available so that two versions
 * of the same Cloud Storage path receive different identifiers.
 */
function createDocumentId(bucket, fileName, generation = '') {
    return crypto
        .createHash('sha256')
        .update(`${bucket}/${fileName}#${generation}`)
        .digest('hex')
        .slice(0, 16);
}

/**
 * Validates required runtime configuration.
 */
function validateEnvironment() {
    const missingVariables = Object.entries(REQUIRED_ENVIRONMENT_VARIABLES)
        .filter(([, value]) => !value)
        .map(([name]) => name);

    if (missingVariables.length > 0) {
        throw new Error(
            `Missing required environment variables: ${missingVariables.join(', ')}`
        );
    }

    if (!/^[a-z0-9-]+$/.test(location)) {
        throw new Error('LOCATION contains unsupported characters');
    }
}

/**
 * Accepts either:
 *
 * project.dataset.table
 * dataset.table
 */
function parseBigQueryTable(tableReference) {
    const parts = tableReference.split('.').map((part) => part.trim());

    if (parts.some((part) => !part)) {
        throw new Error('BQ_TABLE contains an empty project, dataset, or table');
    }

    if (parts.length === 3) {
        return {
            tableProjectId: parts[0],
            datasetId: parts[1],
            tableId: parts[2],
        };
    }

    if (parts.length === 2) {
        return {
            tableProjectId: projectId,
            datasetId: parts[0],
            tableId: parts[1],
        };
    }

    throw new Error(
        'BQ_TABLE must use either project.dataset.table or dataset.table format'
    );
}

/**
 * Returns the final object name without exposing the complete
 * Cloud Storage path.
 */
function getBaseFileName(fileName) {
    return fileName.split('/').pop();
}

/**
 * Produces an archive path that avoids collisions between files with
 * the same basename in different upload folders or object generations.
 */
function createArchivePath(documentId, fileName) {
    const baseFileName = getBaseFileName(fileName);
    return `archive/${documentId}-${baseFileName}`;
}

/**
 * Creates the initial structured record.
 */
function createMappedRecord(fileName) {
    return {
        PatientName: '',
        DateofBirth: null,
        Gender: '',
        ContactNumber: '',
        Address: '',
        InsuranceProvider: '',
        Symptoms: '',
        DoctorName: '',
        AppointmentDate: null,
        confidence: 0,
        DocName: getBaseFileName(fileName),
        ProcessedAt: new Date().toISOString(),
    };
}

/**
 * Maps only explicitly approved Document AI entities.
 */
function mapEntities(entities, fileName) {
    const mappedRecord = createMappedRecord(fileName);

    let totalConfidence = 0;
    let mappedFieldCount = 0;

    for (const entity of entities) {
        const targetField = ENTITY_FIELD_MAP[entity?.type];
        const value = entity?.mentionText?.trim();
        const confidence = Number(entity?.confidence) || 0;

        if (!targetField || !value) {
            continue;
        }

        mappedRecord[targetField] = value;
        totalConfidence += confidence;
        mappedFieldCount += 1;
    }

    if (mappedFieldCount > 0) {
        mappedRecord.confidence = Number(
            (totalConfidence / mappedFieldCount).toFixed(4)
        );
    }

    return {
        mappedRecord,
        mappedFieldCount,
    };
}

exports.processPdf = async (event) => {
    const eventData = getStorageEventData(event);

    const fileName = eventData.name;
    const bucket = eventData.bucket;
    const generation = eventData.generation ?? '';

    if (!fileName || !bucket) {
        writeLog('error', 'invalid_storage_event', {
            reason: 'missing_bucket_or_object_name',
        });

        throw new Error('Storage event is missing a bucket or object name');
    }

    const documentId = createDocumentId(bucket, fileName, generation);

    if (!fileName.toLowerCase().endsWith('.pdf')) {
        writeLog('log', 'document_skipped', {
            documentId,
            reason: 'unsupported_file_type',
        });

        return;
    }

    if (!fileName.startsWith('upload/')) {
        writeLog('log', 'document_skipped', {
            documentId,
            reason: 'object_outside_upload_folder',
        });

        return;
    }

    validateEnvironment();

    const processorName =
        `projects/${projectId}/locations/${location}` +
        `/processors/${processorId}`;

    const documentAiClient = new DocumentProcessorServiceClient({
        apiEndpoint: `${location}-documentai.googleapis.com`,
    });

    const storage = new Storage();

    writeLog('log', 'document_processing_started', {
        documentId,
        mimeType: 'application/pdf',
    });

    try {
        const [fileBuffer] = await storage
            .bucket(bucket)
            .file(fileName)
            .download();

        const [result] = await documentAiClient.processDocument({
            name: processorName,
            rawDocument: {
                content: fileBuffer,
                mimeType: 'application/pdf',
            },
        });

        const document = result.document ?? {};
        const entities = Array.isArray(document.entities)
            ? document.entities
            : [];

        writeLog('log', 'document_extraction_completed', {
            documentId,
            entityCount: entities.length,
        });

        const {
            mappedRecord,
            mappedFieldCount,
        } = mapEntities(entities, fileName);

        writeLog('log', 'document_mapping_completed', {
            documentId,
            mappedFieldCount,
            averageConfidence: mappedRecord.confidence,
        });

        const {
            tableProjectId,
            datasetId,
            tableId,
        } = parseBigQueryTable(bqTable);

        const bigQuery = new BigQuery({
            projectId: tableProjectId,
        });

        try {
            await bigQuery
                .dataset(datasetId)
                .table(tableId)
                .insert([mappedRecord]);

            writeLog('log', 'bigquery_insert_completed', {
                documentId,
                insertedRowCount: 1,
            });
        } catch (error) {
            writeLog('error', 'bigquery_insert_failed', {
                documentId,
                errorType: error?.name || 'UnknownError',
                errorCode: error?.code || 'UNKNOWN',
                failedRowCount: Array.isArray(error?.errors)
                    ? error.errors.length
                    : 1,
            });

            throw error;
        }

        const archivePath = createArchivePath(documentId, fileName);

        await storage
            .bucket(bucket)
            .file(fileName)
            .move(archivePath);

        writeLog('log', 'document_archived', {
            documentId,
        });
    } catch (error) {
        writeLog('error', 'document_processing_failed', {
            documentId,
            errorType: error?.name || 'UnknownError',
            errorCode: error?.code || 'UNKNOWN',
        });

        throw error;
    }
};