# Deployment Guide

This document describes how to deploy the publicly implemented portion of the Healthcare Document Intelligence Pipeline to Google Cloud using synthetic documents.

The deployed flow is:

```text
Synthetic PDF
    ↓
Cloud Storage upload/ prefix
    ↓
Cloud Storage event
    ↓
Cloud Run function
    ↓
Custom Document AI processor
    ↓
Deterministic field mapping
    ↓
BigQuery persistence
    ↓
Cloud Storage archive/ prefix
```

> [!IMPORTANT]
> This repository is a public architecture reconstruction intended only for synthetic documents. Do not use these instructions to process real patient data, protected health information, proprietary documents, or employer-specific configuration.

## Deployment Status

This guide covers the components currently implemented in the public repository:

* Cloud Storage ingestion.
* Event-driven function execution.
* Custom Document AI processing.
* Deterministic entity mapping.
* Aggregate confidence calculation.
* BigQuery insertion.
* Processed-document archival.
* Privacy-conscious operational logging.

The following capabilities are not included in the current deployment:

* Idempotency and duplicate prevention.
* Confidence-based human review.
* LLM normalization.
* RAG indexing.
* Chatbot APIs.
* Infrastructure as code.
* Automated integration tests.
* Continuous deployment.

## Prerequisites

Before starting, install and configure:

* Google Cloud CLI.
* Node.js and npm.
* A Google Cloud project with billing enabled.
* Permission to enable APIs and manage the required resources.
* A custom Document AI processor trained with synthetic documents.
* A synthetic PDF suitable for the processor schema.

Authenticate locally:

```bash
gcloud auth login
gcloud auth application-default login
```

Confirm the active account:

```bash
gcloud auth list
```

Confirm the installed Google Cloud CLI version:

```bash
gcloud version
```

## Repository Setup

Clone the repository:

```bash
git clone https://github.com/avinash2196/healthcare-document-intelligence-pipeline.git
cd healthcare-document-intelligence-pipeline
```

Install the function dependencies:

```bash
cd src/docai-node-func
npm ci
node --check index.js
npm audit --omit=dev
cd ../..
```

The function entry point is:

```text
processPdf
```

The function source directory is:

```text
src/docai-node-func
```

## Deployment Variables

Set the following values before running the remaining commands:

```bash
export PROJECT_ID="your-gcp-project-id"
export PROJECT_NUMBER="$(gcloud projects describe "$PROJECT_ID" --format='value(projectNumber)')"

export FUNCTION_NAME="processPdf"
export FUNCTION_REGION="us-central1"

export BUCKET_NAME="${PROJECT_ID}-document-intelligence"
export BUCKET_LOCATION="US"

export DOCAI_LOCATION="us"
export PROCESSOR_ID="your-document-ai-processor-id"

export BQ_LOCATION="US"
export BQ_DATASET="document_intelligence"
export BQ_TABLE_NAME="extracted_documents"
export BQ_TABLE="${PROJECT_ID}.${BQ_DATASET}.${BQ_TABLE_NAME}"

export RUNTIME_SERVICE_ACCOUNT_NAME="document-intelligence-runtime"
export RUNTIME_SERVICE_ACCOUNT="${RUNTIME_SERVICE_ACCOUNT_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
```

Review the values before continuing:

```bash
printf '%s\n' \
  "PROJECT_ID=${PROJECT_ID}" \
  "PROJECT_NUMBER=${PROJECT_NUMBER}" \
  "FUNCTION_NAME=${FUNCTION_NAME}" \
  "FUNCTION_REGION=${FUNCTION_REGION}" \
  "BUCKET_NAME=${BUCKET_NAME}" \
  "BUCKET_LOCATION=${BUCKET_LOCATION}" \
  "DOCAI_LOCATION=${DOCAI_LOCATION}" \
  "PROCESSOR_ID=${PROCESSOR_ID}" \
  "BQ_TABLE=${BQ_TABLE}" \
  "RUNTIME_SERVICE_ACCOUNT=${RUNTIME_SERVICE_ACCOUNT}"
```

Do not commit these values to the repository.

## Configure the Google Cloud Project

Set the active project:

```bash
gcloud config set project "$PROJECT_ID"
```

Confirm it:

```bash
gcloud config get-value project
```

## Enable Required APIs

Enable the services used by the deployment:

```bash
gcloud services enable \
  artifactregistry.googleapis.com \
  bigquery.googleapis.com \
  cloudbuild.googleapis.com \
  cloudfunctions.googleapis.com \
  documentai.googleapis.com \
  eventarc.googleapis.com \
  iam.googleapis.com \
  logging.googleapis.com \
  pubsub.googleapis.com \
  run.googleapis.com \
  storage.googleapis.com
```

Confirm the required services are enabled:

```bash
gcloud services list --enabled \
  --filter="NAME:(cloudfunctions.googleapis.com OR run.googleapis.com OR eventarc.googleapis.com OR documentai.googleapis.com OR bigquery.googleapis.com OR storage.googleapis.com)"
```

## Create the Cloud Storage Bucket

Create a bucket for synthetic input and archived documents:

```bash
gcloud storage buckets create "gs://${BUCKET_NAME}" \
  --project="$PROJECT_ID" \
  --location="$BUCKET_LOCATION" \
  --uniform-bucket-level-access
```

Create placeholder objects for the two logical prefixes:

```bash
printf '' | gcloud storage cp - "gs://${BUCKET_NAME}/upload/.keep"
printf '' | gcloud storage cp - "gs://${BUCKET_NAME}/archive/.keep"
```

The function processes only PDF files whose object names begin with:

```text
upload/
```

Successfully processed files are moved under:

```text
archive/
```

The bucket, Eventarc trigger, and function locations must be selected carefully. Keep the function and trigger compatible with the bucket location.

## Create the BigQuery Dataset

Create the dataset:

```bash
bq --location="$BQ_LOCATION" mk \
  --dataset \
  --description="Synthetic document intelligence records" \
  "${PROJECT_ID}:${BQ_DATASET}"
```

Create the table:

```bash
bq mk \
  --table \
  --description="Mapped output from synthetic healthcare documents" \
  "${PROJECT_ID}:${BQ_DATASET}.${BQ_TABLE_NAME}" \
  PatientName:STRING,DateofBirth:STRING,Gender:STRING,ContactNumber:STRING,Address:STRING,InsuranceProvider:STRING,Symptoms:STRING,DoctorName:STRING,AppointmentDate:STRING,confidence:FLOAT,DocName:STRING,ProcessedAt:TIMESTAMP
```

The date fields are intentionally created as `STRING` values because the current public implementation does not yet normalize all extracted date formats into validated BigQuery `DATE` values.

Confirm the table:

```bash
bq show \
  --schema \
  --format=prettyjson \
  "${PROJECT_ID}:${BQ_DATASET}.${BQ_TABLE_NAME}"
```

## Configure the Custom Document AI Processor

Create or select a custom Document AI processor in the Google Cloud console.

The processor must be located in the region represented by:

```text
DOCAI_LOCATION
```

The processor should return entity types matching the public mapping:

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

The public repository does not contain:

* Processor training documents.
* Proprietary processor configuration.
* Production processor versions.
* Real patient documents.
* Employer-specific schemas.

Use only synthetic documents for processor training and evaluation.

Record the processor identifier in:

```bash
export PROCESSOR_ID="your-document-ai-processor-id"
```

## Create the Runtime Service Account

Create a dedicated service account:

```bash
gcloud iam service-accounts create "$RUNTIME_SERVICE_ACCOUNT_NAME" \
  --display-name="Document Intelligence Runtime" \
  --description="Runtime identity for the synthetic document-processing function"
```

Confirm that it exists:

```bash
gcloud iam service-accounts describe "$RUNTIME_SERVICE_ACCOUNT"
```

## Grant Cloud Storage Access

The function downloads source objects and moves successfully processed objects to the archive prefix. Grant object-level access on the specific bucket:

```bash
gcloud storage buckets add-iam-policy-binding "gs://${BUCKET_NAME}" \
  --member="serviceAccount:${RUNTIME_SERVICE_ACCOUNT}" \
  --role="roles/storage.objectUser"
```

Do not grant `roles/storage.admin` unless the function genuinely needs to administer buckets.

## Grant Document AI Access

Grant permission to invoke Document AI processors:

```bash
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${RUNTIME_SERVICE_ACCOUNT}" \
  --role="roles/documentai.apiUser"
```

This service account should not receive permissions to train, delete, or administer processors unless those operations are separately required.

## Grant BigQuery Table Access

Grant the runtime service account permission to write to the specific output table:

```bash
bq add-iam-policy-binding \
  --member="serviceAccount:${RUNTIME_SERVICE_ACCOUNT}" \
  --role="roles/bigquery.dataEditor" \
  --table=true \
  "${PROJECT_ID}:${BQ_DATASET}.${BQ_TABLE_NAME}"
```

Avoid granting project-wide BigQuery administrative access.

Verify the table policy:

```bash
bq get-iam-policy \
  "${PROJECT_ID}:${BQ_DATASET}.${BQ_TABLE_NAME}"
```

## Grant Logging Access

Grant permission to write operational logs:

```bash
gcloud projects add-iam-policy-binding "$PROJECT_ID" \
  --member="serviceAccount:${RUNTIME_SERVICE_ACCOUNT}" \
  --role="roles/logging.logWriter"
```

The application logs processing metadata but does not intentionally log extracted entity values, raw Document AI results, mapped records, original storage paths, or processor resource names.

## Deploy the Function

Deploy the function using the second-generation function platform:

```bash
gcloud functions deploy "$FUNCTION_NAME" \
  --gen2 \
  --project="$PROJECT_ID" \
  --region="$FUNCTION_REGION" \
  --runtime="nodejs22" \
  --source="src/docai-node-func" \
  --entry-point="processPdf" \
  --trigger-bucket="$BUCKET_NAME" \
  --trigger-location="$BUCKET_LOCATION" \
  --service-account="$RUNTIME_SERVICE_ACCOUNT" \
  --set-env-vars="PROJECT_ID=${PROJECT_ID},LOCATION=${DOCAI_LOCATION},PROCESSOR_ID=${PROCESSOR_ID},BQ_TABLE=${BQ_TABLE}" \
  --memory="512MiB" \
  --timeout="120s" \
  --max-instances="3"
```

The deployment intentionally does not enable automatic retries.

The current public implementation is not idempotent. If BigQuery insertion succeeds but archival fails, retrying the event can create another row. Add durable idempotency before enabling automatic retries in a production-oriented deployment.

## Verify the Deployment

Describe the deployed function:

```bash
gcloud functions describe "$FUNCTION_NAME" \
  --gen2 \
  --region="$FUNCTION_REGION"
```

Confirm the configured environment variables without exposing their values publicly:

```bash
gcloud functions describe "$FUNCTION_NAME" \
  --gen2 \
  --region="$FUNCTION_REGION" \
  --format="yaml(serviceConfig.environmentVariables.keys())"
```

Confirm the trigger:

```bash
gcloud eventarc triggers list \
  --location="$BUCKET_LOCATION"
```

## Run a Synthetic Smoke Test

Prepare a synthetic PDF matching the processor schema.

Do not use a real patient intake form or a document containing actual personal information.

Upload the synthetic PDF:

```bash
gcloud storage cp \
  "examples/synthetic-input/patient-intake-example.pdf" \
  "gs://${BUCKET_NAME}/upload/patient-intake-example.pdf"
```

When the repository contains only the Markdown example, export it to PDF locally before uploading it. Review the generated PDF to confirm that it contains only fictional information.

## Review Function Logs

Read recent logs:

```bash
gcloud functions logs read "$FUNCTION_NAME" \
  --gen2 \
  --region="$FUNCTION_REGION" \
  --limit=50
```

Expected structured events include:

```text
document_processing_started
document_extraction_completed
document_mapping_completed
bigquery_insert_completed
document_archived
```

Logs should not contain:

* Patient names.
* Birth dates.
* Addresses.
* Symptoms.
* Insurance information.
* Raw Document AI entities.
* Complete mapped records.
* Original object names or paths.
* Processor resource names.

## Verify the Archived Document

List archived objects:

```bash
gcloud storage ls "gs://${BUCKET_NAME}/archive/**"
```

After successful processing, the source PDF should no longer remain under the original `upload/` path.

## Verify the BigQuery Record

Query the latest synthetic record:

```bash
bq query \
  --use_legacy_sql=false \
  --max_rows=10 \
  "
  SELECT
    PatientName,
    DateofBirth,
    Gender,
    InsuranceProvider,
    DoctorName,
    AppointmentDate,
    confidence,
    DocName,
    ProcessedAt
  FROM \`${BQ_TABLE}\`
  ORDER BY ProcessedAt DESC
  LIMIT 10
  "
```

Review the result only in an authorized development environment.

Do not copy output containing sensitive or proprietary information into GitHub issues, pull requests, screenshots, or public logs.

## Troubleshooting

### Function is not triggered

Check:

* The file is a PDF.
* The object path begins with `upload/`.
* The bucket and trigger locations are compatible.
* Eventarc is enabled.
* The function deployment completed successfully.
* The Eventarc trigger exists.

List Eventarc triggers:

```bash
gcloud eventarc triggers list \
  --location="$BUCKET_LOCATION"
```

### Missing environment variables

The function requires:

```text
PROJECT_ID
LOCATION
PROCESSOR_ID
BQ_TABLE
```

Update the deployment:

```bash
gcloud functions deploy "$FUNCTION_NAME" \
  --gen2 \
  --region="$FUNCTION_REGION" \
  --update-env-vars="PROJECT_ID=${PROJECT_ID},LOCATION=${DOCAI_LOCATION},PROCESSOR_ID=${PROCESSOR_ID},BQ_TABLE=${BQ_TABLE}"
```

### Document AI permission error

Confirm that the runtime service account has:

```text
roles/documentai.apiUser
```

Also confirm:

* The processor exists.
* The processor ID is correct.
* The configured processor location is correct.
* The processor version is enabled.
* The application uses the correct regional Document AI endpoint.

### Cloud Storage permission error

Confirm that the runtime service account has object access to the specific bucket:

```bash
gcloud storage buckets get-iam-policy "gs://${BUCKET_NAME}"
```

The function must be able to:

* Read the source object.
* Create the archived object.
* Delete or move the original object.

### BigQuery permission error

Confirm the table IAM policy:

```bash
bq get-iam-policy \
  "${PROJECT_ID}:${BQ_DATASET}.${BQ_TABLE_NAME}"
```

Confirm the table exists:

```bash
bq show \
  "${PROJECT_ID}:${BQ_DATASET}.${BQ_TABLE_NAME}"
```

### BigQuery schema error

The current implementation writes extracted dates as strings. Ensure the public demonstration table uses compatible field types.

Normalization into validated `DATE` values should be added before changing those columns to BigQuery `DATE`.

### Duplicate rows

Duplicate rows can occur because Cloud Storage events can be delivered more than once and the current public implementation does not maintain an idempotency record.

Do not solve this with a simple in-memory check. A production design should use a durable fingerprint, unique processing record, object generation identifier, or equivalent idempotency mechanism.

### Archive collision

If multiple uploaded documents have the same basename, they may target the same archive name unless the implementation preserves relative paths or includes the generated document identifier.

Use unique synthetic filenames until archive collision handling is implemented.

## Updating the Function

After changing the source:

```bash
cd src/docai-node-func
npm ci
node --check index.js
npm audit --omit=dev
cd ../..
```

Redeploy:

```bash
gcloud functions deploy "$FUNCTION_NAME" \
  --gen2 \
  --project="$PROJECT_ID" \
  --region="$FUNCTION_REGION" \
  --runtime="nodejs22" \
  --source="src/docai-node-func" \
  --entry-point="processPdf" \
  --trigger-bucket="$BUCKET_NAME" \
  --trigger-location="$BUCKET_LOCATION" \
  --service-account="$RUNTIME_SERVICE_ACCOUNT" \
  --set-env-vars="PROJECT_ID=${PROJECT_ID},LOCATION=${DOCAI_LOCATION},PROCESSOR_ID=${PROCESSOR_ID},BQ_TABLE=${BQ_TABLE}" \
  --memory="512MiB" \
  --timeout="120s" \
  --max-instances="3"
```

## Removing the Demonstration Deployment

Delete the function:

```bash
gcloud functions delete "$FUNCTION_NAME" \
  --gen2 \
  --region="$FUNCTION_REGION"
```

Delete the synthetic bucket and its objects:

```bash
gcloud storage rm --recursive "gs://${BUCKET_NAME}"
```

Delete the BigQuery dataset:

```bash
bq rm \
  --recursive \
  --dataset \
  "${PROJECT_ID}:${BQ_DATASET}"
```

Delete the runtime service account:

```bash
gcloud iam service-accounts delete "$RUNTIME_SERVICE_ACCOUNT"
```

Review project IAM bindings and remove bindings that are no longer required.

## Production Hardening Requirements

Before adapting this architecture for a production environment, add and independently validate:

* Durable idempotency and document deduplication.
* Malware and file validation.
* Document size and page-count limits.
* Field-level confidence storage.
* Schema and type validation.
* Low-confidence human review.
* Dead-letter and replay handling.
* Data retention and deletion workflows.
* Explicit audit requirements.
* Restricted network paths where required.
* Secret-management integration.
* Infrastructure as code.
* Automated tests and CI.
* Operational alerts and dashboards.
* Processor and mapping version tracking.
* Access reviews.
* Threat modeling.
* Privacy and compliance review.

This deployment guide does not establish production readiness, HIPAA compliance, clinical correctness, or regulatory certification.
