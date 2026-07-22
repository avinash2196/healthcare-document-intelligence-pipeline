'use strict';

const crypto = require('crypto');

const {
    DocumentProcessorServiceClient,
} = require('@google-cloud/documentai').v1;
const { BigQuery } = require('@google-cloud/bigquery');
const { Storage } = require('@google-cloud/storage');

const projectId = process.env.PROJECT_ID;
const location = process.env.LOCATION;
const processorId = process.env.PROCESSOR_ID;
const bqTable = process.env.BQ_TABLE;

const REQUIRED_ENVIRONMENT_VARIABLES = {
    PROJECT_ID: projectId,
    LOCATION: location,
    PROCESSOR_ID: processorId,
    BQ_TABLE: bqTable,
};

/**
 * Writes structured logs without including document content, filenames,
 * Cloud Storage paths, patient fields, or infrastructure identifiers.
 */
function writeLog(level, eventName, details = {}) {
    const payload = {
        event: eventName,
        ...details,
    };

    const logMethod =
        typeof console[level] === 'function' ? console[level] : console.log;

    logMethod(JSON.stringify(payload));
}

/**
 * Supports both first-generation background events and second-generation
 * CloudEvents.
 */
function getStorageEventData(event) {
    return event?.data ?? event ?? {};
}

/**
 * Creates a deterministic correlation identifier without logging the original
 * bucket name or object path.
 */
function createDocumentId(bucket, fileName) {
    return crypto
        .createHash('sha256')
        .update(`${bucket}/${fileName}`)
        .digest('hex')
        .slice(0, 12);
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
}

/**
 * Accepts either:
 *   project.dataset.table
 *   dataset.table
 */
function parseBigQueryTable(tableReference) {
    const parts = tableReference.split('.');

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
 * Returns only the final object name, not its complete Cloud Storage path.
 */
function getBaseFileName(fileName) {
    return fileName.split('/').pop();
}

exports.processPdf = async (event, context) => {
    const eventData = getStorageEventData(event);
    const fileName = eventData.name;
    const bucket = eventData.bucket;

    if (!fileName || !bucket) {
        writeLog('error', 'invalid_storage_event', {
            reason: 'missing_bucket_or_object_name',
        });

        throw new Error('Storage event is missing a bucket or object name');
    }

    const documentId = createDocumentId(bucket, fileName);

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

    const documentAiClient = new DocumentProcessorServiceClient();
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

        const mappedRecord = {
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

        let totalConfidence = 0;
        let mappedFieldCount = 0;

        for (const entity of entities) {
            const key = entity.type;
            const value = entity.mentionText?.trim();
            const confidence = Number(entity.confidence) || 0;

            if (
                !key ||
                !value ||
                !Object.prototype.hasOwnProperty.call(mappedRecord, key)
            ) {
                continue;
            }

            mappedRecord[key] = value;
            totalConfidence += confidence;
            mappedFieldCount += 1;
        }

        if (mappedFieldCount > 0) {
            mappedRecord.confidence = Number(
                (totalConfidence / mappedFieldCount).toFixed(4)
            );
        }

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

        const archivePath = `archive/${getBaseFileName(fileName)}`;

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