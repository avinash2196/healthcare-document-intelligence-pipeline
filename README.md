# Healthcare Document Intelligence Pipeline
[![Code Validation](https://github.com/avinash2196/healthcare-document-intelligence-pipeline/actions/workflows/ci.yml/badge.svg)](https://github.com/avinash2196/healthcare-document-intelligence-pipeline/actions/workflows/ci.yml)

An event-driven document-processing pipeline that extracts structured information from synthetic healthcare documents using Google Cloud Document AI, Cloud Functions, Cloud Storage, and BigQuery.

> [!IMPORTANT]
> This public repository reconstructs the architecture using synthetic documents. It contains no proprietary code, production data, patient information, protected health information, or employer-specific configuration.

![Healthcare document intelligence pipeline architecture](docs/architecture/healthcare-document-intelligence-pipeline.png)

## Implementation Status

| Capability                                | Public repository status                |
| ----------------------------------------- | --------------------------------------- |
| PDF ingestion from Cloud Storage          | Implemented                             |
| Event-driven Cloud Function               | Implemented                             |
| Custom Document AI processor integration  | Implemented                             |
| Deterministic entity-to-field mapping     | Implemented                             |
| Extraction confidence aggregation         | Implemented                             |
| BigQuery persistence                      | Implemented                             |
| Processed-document archival               | Implemented                             |
| Structured, privacy-conscious logging     | Implemented                             |
| Idempotency and duplicate prevention      | Planned                                 |
| Confidence-based human review             | Designed; public reconstruction planned |
| Deterministic field normalization         | Planned                                 |
| LLM-assisted normalization and enrichment | Designed; public reconstruction planned |
| Chatbot and RAG retrieval                 | Designed; public reconstruction planned |
| Infrastructure as code                    | Planned                                 |
| Automated tests and CI                    | Planned                                 |

## Problem Statement

Healthcare organizations often receive information in semi-structured documents such as intake forms, referral documents, questionnaires, and administrative records.

Manually reading these documents and transferring their contents into structured systems can be slow, inconsistent, and difficult to scale.

This project demonstrates an event-driven architecture that:

1. Receives a synthetic PDF document.
2. Sends the document to a custom Google Cloud Document AI processor.
3. Extracts configured entities.
4. Maps those entities into a structured record.
5. Calculates an aggregate extraction-confidence score.
6. Persists the result to BigQuery.
7. Archives the processed document.

The repository focuses on architecture, document extraction, data mapping, operational safety, and clear separation between publicly implemented components and broader production-design concepts.

## Architecture Overview

The publicly implemented processing flow is:

```text
Synthetic PDF
      |
      v
Cloud Storage upload/ prefix
      |
      v
Cloud Storage event
      |
      v
Cloud Function
      |
      v
Custom Document AI processor
      |
      v
Deterministic entity mapping
      |
      v
Confidence aggregation
      |
      v
BigQuery
      |
      v
Cloud Storage archive/ prefix
```

The broader architecture also considers:

* Confidence-based human review.
* Idempotency and duplicate-document detection.
* Deterministic and LLM-assisted normalization.
* Retrieval-augmented document access.
* A chatbot API.
* Auditability and monitoring.
* Infrastructure as code.
* Automated testing and deployment validation.

These additional capabilities are documented as designs or roadmap items and are not presented as implemented public code.

## What Is Implemented

The current public implementation includes:

* Validation of required environment variables.
* Support for Cloud Storage events.
* Processing of PDF documents placed under an `upload/` prefix.
* Integration with a custom Document AI processor.
* Extraction of configured document entities.
* Mapping of recognized entity types into an application record.
* Average-confidence calculation across mapped fields.
* Insertion of the structured record into BigQuery.
* Movement of successfully processed documents to an `archive/` prefix.
* Structured operational logging without logging extracted field values.
* Sanitized error logging.
* A deterministic document correlation identifier derived from the storage location.

The implementation is located in:

```text
src/docai-node-func/index.js
```

## Processing Flow

### 1. Document upload

A synthetic PDF is uploaded to a Cloud Storage path beginning with:

```text
upload/
```

Objects outside this prefix are ignored.

### 2. Event invocation

A Cloud Storage event invokes the Cloud Function.

The function validates that the event contains:

* A bucket name.
* An object name.
* A supported PDF file.

### 3. Document download

The function downloads the PDF into memory for processing.

This public reconstruction is intended for small demonstration documents. A production implementation should define document-size limits and consider memory, timeout, and asynchronous-processing requirements.

### 4. Document AI extraction

The PDF is sent to a configured custom Document AI processor.

The processor returns entities that may include:

* Patient name.
* Date of birth.
* Gender.
* Contact number.
* Address.
* Insurance provider.
* Symptoms.
* Doctor name.
* Appointment date.

The exact entity names must match the custom processor configuration and the application mapping.

### 5. Deterministic mapping

Recognized entities are mapped into a structured application record.

Unknown entity types are ignored.

This approach prevents unexpected processor output from modifying application-managed metadata fields.

### 6. Confidence aggregation

The function calculates an average confidence score across successfully mapped entities.

The score is intended as an operational signal. It is not a clinical-quality measurement and should not be used as the sole basis for an automated healthcare decision.

### 7. BigQuery persistence

The mapped record is inserted into a configured BigQuery table.

The stored record includes:

* Extracted fields.
* Average confidence.
* Source document name.
* Processing timestamp.

### 8. Document archival

After a successful BigQuery insert, the source document is moved from the `upload/` prefix to the `archive/` prefix.

A production implementation should additionally address:

* Duplicate event delivery.
* Partial failure after BigQuery insertion.
* Archive-name collisions.
* Transactional consistency across storage and persistence operations.

## Custom Document AI Processor

This project assumes that a custom Google Cloud Document AI processor has already been created and trained.

The processor is external to this repository because its configuration and training assets are environment-specific.

The processor should expose entity types that align with the application mapping, such as:

```text
PatientName
DateofBirth
Gender
ContactNumber
Address
InsuranceProvider
Symptoms
DoctorName
AppointmentDate
```

The public repository does not include:

* Proprietary training documents.
* Production processor configuration.
* Processor evaluation datasets.
* Real patient forms.
* Employer-specific extraction schemas.

All demonstrations must use synthetic documents.

## Entity Mapping

The application maps supported Document AI entity types into a structured record.

Example mapping:

| Document AI entity  | Output field        |
| ------------------- | ------------------- |
| `PatientName`       | `PatientName`       |
| `DateofBirth`       | `DateofBirth`       |
| `Gender`            | `Gender`            |
| `ContactNumber`     | `ContactNumber`     |
| `Address`           | `Address`           |
| `InsuranceProvider` | `InsuranceProvider` |
| `Symptoms`          | `Symptoms`          |
| `DoctorName`        | `DoctorName`        |
| `AppointmentDate`   | `AppointmentDate`   |

The current implementation uses extracted text directly after trimming whitespace.

It does not yet normalize values such as:

* Dates in different formats.
* Phone numbers.
* Addresses.
* Provider names.
* Medical terminology.
* Abbreviations.
* Misspellings.

Normalization is intentionally separated from extraction so the repository does not imply that raw Document AI output is already production-ready.

## BigQuery Data Flow

The function writes one structured record for each successfully processed document.

An illustrative schema is:

| Field               | Suggested BigQuery type      |
| ------------------- | ---------------------------- |
| `PatientName`       | `STRING`                     |
| `DateofBirth`       | `STRING` or validated `DATE` |
| `Gender`            | `STRING`                     |
| `ContactNumber`     | `STRING`                     |
| `Address`           | `STRING`                     |
| `InsuranceProvider` | `STRING`                     |
| `Symptoms`          | `STRING`                     |
| `DoctorName`        | `STRING`                     |
| `AppointmentDate`   | `STRING` or validated `DATE` |
| `confidence`        | `FLOAT`                      |
| `DocName`           | `STRING`                     |
| `ProcessedAt`       | `TIMESTAMP`                  |

For the current reconstruction, date fields may be stored as strings unless explicit normalization and validation are added.

A production implementation should also consider:

* A generated document identifier.
* Source-object generation number.
* Processing status.
* Processor version.
* Field-level confidence.
* Validation errors.
* Review status.
* Deduplication fingerprint.
* Retention metadata.
* Audit timestamps.

## Complete Production Architecture

The complete production-oriented design extends the public pipeline with several additional layers.

```text
Document source
      |
      v
Secure ingestion
      |
      v
Validation and malware scanning
      |
      v
Document AI extraction
      |
      v
Schema and type validation
      |
      +-----------------------+
      |                       |
      v                       v
High confidence          Low confidence
      |                       |
      v                       v
Normalization          Human review queue
      |                       |
      +-----------+-----------+
                  |
                  v
        Structured persistence
                  |
                  v
      Search and retrieval index
                  |
                  v
         RAG and chatbot API
```

The public repository currently implements the extraction and persistence path only.

## LLM Normalization and Enrichment Design

A broader document-intelligence architecture may include an LLM-assisted normalization layer after deterministic extraction.

Potential responsibilities include:

* Standardizing inconsistent field formats.
* Resolving abbreviations.
* Converting free text into controlled categories.
* Producing structured summaries.
* Identifying missing or contradictory information.
* Enriching extracted records with derived metadata.

The LLM layer should not replace deterministic validation.

A safer production flow would be:

```text
Document AI output
      |
      v
Deterministic schema validation
      |
      v
Deterministic normalization
      |
      v
LLM-assisted enrichment
      |
      v
Output validation
      |
      v
Human review when required
```

Recommended controls include:

* Strict structured-output schemas.
* Field allowlists.
* Prompt-injection defenses.
* Redaction or exclusion of unnecessary sensitive information.
* Model and prompt versioning.
* Confidence thresholds.
* Evaluation datasets.
* Human approval for uncertain or high-impact output.
* No autonomous clinical decision-making.

The LLM normalization service is a documented design and is not currently implemented in this repository.

## Chatbot and RAG Design

The broader design also includes conversational access to processed document information.

A possible RAG flow is:

```text
Approved structured records
      |
      v
Chunking and metadata creation
      |
      v
Embedding generation
      |
      v
Vector or hybrid index
      |
      v
Access-controlled retrieval
      |
      v
LLM response generation
      |
      v
Citations and audit logging
```

A chatbot API should:

* Authenticate every user.
* Enforce document-level authorization.
* Retrieve only records the caller is permitted to access.
* Include source references in responses.
* Avoid returning unsupported conclusions.
* Protect against prompt injection from uploaded documents.
* Log access events without logging unnecessary document content.
* Support deletion and retention policies.
* Clearly distinguish extracted facts from generated summaries.

The chatbot and RAG layers are design and roadmap items. They are not included as runnable public components.

## Security and Privacy

This repository is intended only for synthetic data.

It must not be used to upload or process:

* Real patient documents.
* Protected health information.
* Personally identifiable production data.
* Credentials.
* Proprietary employer documents.
* Confidential processor-training data.

The implementation avoids logging:

* Extracted healthcare field values.
* Raw Document AI entities.
* Complete structured records.
* Original Cloud Storage paths.
* Processor resource names.
* Detailed BigQuery row contents.

Operational logs contain non-identifying information such as:

* Processing event name.
* Hashed correlation identifier.
* Entity count.
* Mapped-field count.
* Aggregate confidence.
* Sanitized error type and code.

Additional security considerations are documented in:

```text
docs/security-and-privacy.md
```

This project does not claim:

* HIPAA compliance.
* Regulatory certification.
* Production readiness.
* Clinical correctness.
* Suitability for medical diagnosis or treatment.

Compliance depends on deployment-specific controls, contracts, organizational policies, risk assessments, audits, and operational procedures outside the scope of this public reconstruction.

## Synthetic Example

Synthetic demonstration files are available under:

```text
examples/
```

Example input:

```text
examples/synthetic-input/patient-intake-example.md
```

Example output:

```text
examples/synthetic-output/extracted-record.json
```

All names, addresses, phone numbers, providers, symptoms, and dates in the examples are fictional.

The examples demonstrate document extraction and field mapping only. They do not represent a real patient record or establish clinical accuracy.

## Repository Structure

```text
healthcare-document-intelligence-pipeline/
├── README.md
├── LICENSE
├── SECURITY.md
├── .env.example
├── .gitignore
├── docs/
│   ├── architecture/
│   │   ├── healthcare-document-intelligence-pipeline.drawio
│   │   └── healthcare-document-intelligence-pipeline.png
│   ├── deployment.md
│   └── security-and-privacy.md
├── examples/
│   ├── README.md
│   ├── synthetic-input/
│   │   └── patient-intake-example.md
│   └── synthetic-output/
│       └── extracted-record.json
└── src/
    └── docai-node-func/
        ├── index.js
        ├── package.json
        ├── package-lock.json
        └── .gcloudignore
```

## Configuration

Copy the example environment file:

```bash
cp .env.example .env
```

Configure the following variables:

```dotenv
PROJECT_ID=your-gcp-project-id
LOCATION=us
PROCESSOR_ID=your-document-ai-processor-id
BQ_TABLE=your-gcp-project-id.document_intelligence.extracted_documents
```

### Environment variables

| Variable       | Description                                                         |
| -------------- | ------------------------------------------------------------------- |
| `PROJECT_ID`   | Google Cloud project containing the configured services             |
| `LOCATION`     | Document AI processor region                                        |
| `PROCESSOR_ID` | Custom Document AI processor identifier                             |
| `BQ_TABLE`     | BigQuery table in `project.dataset.table` or `dataset.table` format |

Do not commit `.env`, service-account keys, credentials, processor identifiers, or production configuration.

## Prerequisites

A demonstration deployment requires:

* A Google Cloud project.
* A Cloud Storage bucket.
* A custom Document AI processor.
* A BigQuery dataset and table.
* A service account with least-privilege access.
* A supported Node.js runtime.
* Google Cloud CLI authentication.

Required Google Cloud services may include:

* Cloud Functions.
* Cloud Build.
* Eventarc.
* Cloud Storage.
* Document AI.
* BigQuery.
* Artifact Registry.
* Cloud Logging.

The exact services depend on the deployment model and Google Cloud generation selected.

## Local Validation

Install dependencies:

```bash
cd src/docai-node-func
npm ci
```

Validate JavaScript syntax:

```bash
node --check index.js
```

Review dependencies:

```bash
npm audit --omit=dev
```

The current repository does not yet include a complete local Document AI emulator or automated integration-test environment.

## Deployment

Deployment details are maintained in:

```text
docs/deployment.md
```

An illustrative Cloud Function deployment command is:

```bash
gcloud functions deploy processPdf \
  --gen2 \
  --runtime=<supported-nodejs-runtime> \
  --region=<function-region> \
  --source=src/docai-node-func \
  --entry-point=processPdf \
  --trigger-bucket=<input-bucket> \
  --set-env-vars="PROJECT_ID=<project-id>,LOCATION=<processor-location>,PROCESSOR_ID=<processor-id>,BQ_TABLE=<project.dataset.table>"
```

Before deployment:

1. Create the BigQuery dataset and table.
2. Configure the custom Document AI processor.
3. Create the Cloud Storage bucket.
4. Create a least-privilege service account.
5. Grant only the required permissions.
6. Confirm that the bucket and function locations are compatible.
7. Use synthetic documents only.

Example input location:

```text
gs://<input-bucket>/upload/patient-intake-example.pdf
```

After successful processing, the file should be moved under:

```text
gs://<input-bucket>/archive/
```

## Required Permissions

The runtime service account may require permissions to:

* Read and move objects in the configured Cloud Storage bucket.
* Invoke the configured Document AI processor.
* Insert rows into the configured BigQuery table.
* Write operational logs.

Avoid broad project-level roles when narrower resource-level roles are sufficient.

Do not use owner or editor roles for the runtime service account.

## Current Limitations

The public reconstruction currently has the following limitations:

1. **No idempotency guarantee**

   Cloud events may be delivered more than once. A retry after a partial failure could create duplicate BigQuery records.

2. **No document deduplication**

   The pipeline does not yet detect identical documents uploaded under different names or paths.

3. **No transactional boundary**

   BigQuery insertion and Cloud Storage archival are separate operations.

4. **No field-level confidence persistence**

   The implementation calculates one average confidence value rather than storing confidence for every extracted field.

5. **No human-review workflow**

   Low-confidence documents are not currently routed to a review queue.

6. **Limited type normalization**

   Dates, telephone numbers, addresses, and other fields are stored primarily as extracted text.

7. **No schema-version management**

   Processor-version and mapping-version metadata are not yet persisted.

8. **No automated tests**

   Unit, integration, and end-to-end tests are planned.

9. **No CI pipeline**

   Automated formatting, security checks, tests, and deployment validation are planned.

10. **No infrastructure as code**

    Google Cloud resources are not yet provisioned using Terraform.

11. **No runnable LLM service**

    LLM normalization and enrichment are documented as architecture only.

12. **No runnable chatbot**

    RAG indexing and chatbot APIs are documented as architecture only.

13. **No compliance claim**

    The repository demonstrates architectural concepts but does not establish HIPAA compliance or production readiness.

## Roadmap

Planned improvements include:

* [ ] Add idempotency and document deduplication.
* [ ] Persist a stable document identifier.
* [ ] Prevent duplicate BigQuery rows during event retries.
* [ ] Add deterministic date and phone-number normalization.
* [ ] Persist field-level confidence.
* [ ] Route low-confidence extractions to human review.
* [ ] Add structured validation errors.
* [ ] Add an LLM-assisted normalization service.
* [ ] Add output-schema validation for LLM responses.
* [ ] Add an access-controlled retrieval layer.
* [ ] Add a chatbot API with citations.
* [ ] Add prompt-injection and retrieval-security controls.
* [ ] Provision infrastructure with Terraform.
* [ ] Add unit and integration tests.
* [ ] Add GitHub Actions CI.
* [ ] Add operational metrics and dashboards.
* [ ] Add dead-letter and replay handling.
* [ ] Add retention and deletion workflows.

## Responsible Use

This project is intended for:

* Architecture demonstration.
* Cloud engineering learning.
* Synthetic document-processing experiments.
* Portfolio discussion.
* Security-conscious design exploration.

It is not intended for:

* Medical diagnosis.
* Treatment recommendations.
* Clinical decision-making.
* Processing real patient information without appropriate controls.
* Deployment as a production healthcare system without independent review.

## Contributing

Contributions should:

* Use synthetic data only.
* Avoid proprietary or patient information.
* Include tests when applicable.
* Preserve the distinction between implemented, designed, and planned capabilities.
* Avoid claims of regulatory compliance.
* Follow the security-reporting process in `SECURITY.md`.

Do not disclose suspected vulnerabilities through a public issue.

## License

This project is licensed under the MIT License. See [LICENSE](LICENSE) for details.
