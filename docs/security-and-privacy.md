# Security and Privacy Considerations

This document describes the security and privacy boundaries of the public Healthcare Document Intelligence Pipeline reconstruction.

> [!IMPORTANT]
> This repository is intended only for synthetic documents. It contains no proprietary code, production data, patient information, protected health information, processor-training documents, or employer-specific configuration.

## Purpose

The project demonstrates a security-conscious architecture for:

* Receiving synthetic PDF documents.
* Extracting configured fields with Google Cloud Document AI.
* Mapping extracted entities into structured records.
* Persisting the records to BigQuery.
* Archiving successfully processed documents.
* Documenting possible LLM and RAG extensions.

The repository does not claim to be a complete security implementation or a deployable healthcare-compliance solution.

## Public Repository Boundary

The public repository may contain:

* Application source code.
* Architecture diagrams.
* Synthetic input documents.
* Synthetic example output.
* Placeholder configuration.
* Security design documentation.
* Deployment instructions.
* Roadmap items.

The public repository must not contain:

* Real patient documents.
* Protected health information.
* Personally identifiable production data.
* Proprietary source code.
* Employer-specific configuration.
* Actual service-account credentials.
* Private keys.
* API keys.
* Real processor identifiers.
* Production bucket names.
* Production BigQuery records.
* Confidential processor-training documents.
* Screenshots containing sensitive data.

All examples must be visibly synthetic and fictional.

## Data Classification

For this public reconstruction, all committed input and output must be classified as:

```text
Synthetic demonstration data
```

A production-oriented implementation would require a formal classification system covering categories such as:

* Public.
* Internal.
* Confidential.
* Personally identifiable information.
* Protected health information.
* Security credentials.
* Audit information.

The classification applied in a real organization would determine:

* Who may access the data.
* Where the data may be stored.
* How long the data may be retained.
* Whether the data may be processed by an external model.
* Which logs and alerts may contain metadata.
* Which deletion and legal-hold rules apply.

## Current Data Flow

The public implementation follows this path:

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
Deterministic entity mapping
    ↓
BigQuery record
    ↓
Cloud Storage archive/ prefix
```

The current public code processes the document in memory and does not intentionally write a temporary local copy.

A production implementation must independently assess:

* Maximum document size.
* Maximum page count.
* Memory usage.
* Function timeout.
* Malformed documents.
* Password-protected documents.
* Embedded content.
* Malware risk.
* Decompression or parser attacks.

## Trust Boundaries

The primary trust boundaries are:

1. **Document source to Cloud Storage**

   The source of an uploaded document may not be trusted.

2. **Cloud Storage to the function**

   The function must validate the event and object path before processing.

3. **Function to Document AI**

   The function transmits document content to a configured processor.

4. **Document AI to application mapping**

   Extracted entities are untrusted input and must be validated before persistence.

5. **Function to BigQuery**

   Only validated and expected fields should be persisted.

6. **Processed data to future LLM or RAG services**

   Model prompts, retrieved context, and generated responses create additional security and privacy risks.

7. **Administrators and operators**

   Human access to documents, logs, processor configuration, and BigQuery records must be authorized and auditable.

## Synthetic Data Requirement

Only synthetic documents may be used with the public reconstruction.

Synthetic examples must:

* Use fictional names.
* Use fictional addresses.
* Use reserved or clearly fictional telephone numbers.
* Avoid real insurance identifiers.
* Avoid real patient identifiers.
* Avoid real medical record numbers.
* Avoid copied clinical notes.
* Avoid employer-specific document layouts when those layouts are confidential.
* Include a visible statement that the content is synthetic.

Synthetic data should not be created by lightly modifying a real patient record. Create examples independently from fictional details.

## Data Minimization

The pipeline should collect and retain only the fields required for the stated demonstration.

The current mapping includes fields such as:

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

These fields are retained only to demonstrate document extraction and structured mapping.

A production design should evaluate each field independently and ask:

* Is the field required?
* Is the full value required?
* Can the value be tokenized or pseudonymized?
* Can the value be removed after processing?
* Does the field need to be available to an LLM?
* Does the field need to be indexed for retrieval?
* What is the shortest defensible retention period?

Do not send an entire document to a downstream component when only a limited subset of fields is required.

## Logging Policy

Application logs must not intentionally contain:

* Extracted field values.
* Raw Document AI entities.
* Full mapped records.
* Original document contents.
* Full Cloud Storage paths.
* Original filenames when they may contain identifiers.
* Processor resource names.
* BigQuery row contents.
* Credentials or environment-variable values.
* Complete stack traces containing sensitive context.

The public implementation uses structured operational events such as:

```text
document_processing_started
document_extraction_completed
document_mapping_completed
bigquery_insert_completed
document_archived
document_processing_failed
```

Permitted log metadata may include:

* Non-identifying correlation ID.
* Event name.
* MIME type.
* Entity count.
* Mapped-field count.
* Aggregate confidence.
* Sanitized error type.
* Sanitized error code.

The correlation identifier is intended for operational tracing. It must not be treated as encryption, anonymization, or a replacement for access control.

## Error Handling

Errors should expose enough information for troubleshooting without exposing document content.

Preferred error details include:

* Failure stage.
* Correlation identifier.
* Error category.
* Sanitized provider error code.
* Retry eligibility.
* Processing timestamp.

Avoid logging:

* Request payloads.
* Document contents.
* Extracted text.
* BigQuery failed-row contents.
* Storage paths containing names or identifiers.
* Authentication tokens.
* Environment variables.
* Model prompts containing sensitive data.

Detailed troubleshooting data, when genuinely required, should be restricted to an approved, access-controlled diagnostic workflow with a defined retention period.

## Identity and Access Management

Use a dedicated runtime service account.

The runtime service account should receive only the permissions required to:

* Read source objects from the configured bucket.
* Create archived objects.
* Remove or move processed source objects.
* Invoke the configured Document AI processor.
* Insert rows into the configured BigQuery table.
* Write operational logs.

Avoid:

* Owner roles.
* Editor roles.
* Broad project-wide administration.
* Shared human and workload identities.
* Long-lived service-account keys.
* Reusing the deployment identity as the runtime identity.

Grant access at the narrowest practical resource level:

* Bucket-level access for Cloud Storage.
* Processor invocation access for Document AI.
* Table-level or dataset-level access for BigQuery.
* Project-level logging permission only when necessary.

Review runtime permissions periodically and remove unused access.

## Authentication and Credentials

The repository must not contain:

* Service-account JSON files.
* Application default credential files.
* Private keys.
* API keys.
* OAuth client secrets.
* Access tokens.
* Refresh tokens.
* Signed URLs.
* Real `.env` files.

Use workload identity or platform-managed service accounts for deployed workloads.

For local development, use approved developer authentication and do not share local credential files.

The repository `.gitignore` excludes common credential and environment files, but ignore rules do not protect files that were already committed. Review Git history when a credential is suspected to have been exposed.

If a credential is committed:

1. Revoke or rotate it immediately.
2. Remove it from the current repository state.
3. Assess whether history must be rewritten.
4. Review logs for unauthorized use.
5. Document the incident through the approved security process.

Deleting a credential from the latest commit does not invalidate the credential or remove it from earlier history.

## Cloud Storage Security

The storage bucket should:

* Use uniform bucket-level access.
* Deny public access.
* Use a dedicated runtime identity.
* Separate synthetic development data from any restricted environment.
* Apply retention and lifecycle policies appropriate to the environment.
* Restrict administrative access.
* Record access events when required.
* Avoid filenames containing personal information.

The public implementation uses:

```text
upload/
archive/
```

as logical prefixes.

Prefixes are organizational conventions, not security boundaries. IAM controls should not assume that an object is protected merely because it is stored under a particular prefix.

A production design may use separate buckets for:

* Inbound documents.
* Quarantined documents.
* Processing.
* Human review.
* Archived documents.
* Rejected documents.

## Filename Privacy

The current demonstration persists the source basename as `DocName`.

In a production environment:

* Do not place patient names, dates of birth, medical record numbers, or other identifiers in filenames.
* Prefer generated document identifiers.
* Store the original filename only when there is a justified business requirement.
* Restrict access to filename metadata.
* Apply the same retention and deletion rules to metadata as to document content.

A hashed correlation identifier does not make a predictable filename anonymous when the original value can be guessed.

## Document Validation

The current public implementation verifies:

* A bucket and object name are present.
* The object path begins with `upload/`.
* The filename ends in `.pdf`.

This is not sufficient for an untrusted production upload.

A production implementation should add:

* Content-type verification.
* File-signature validation.
* Maximum file-size checks.
* Maximum page-count checks.
* Malware scanning.
* Password-protection handling.
* Corrupt-document handling.
* Duplicate detection.
* Unsupported-content rejection.
* Quarantine for suspicious files.

A filename extension alone does not establish that a file is a valid or safe PDF.

## Document AI Security

The Document AI processor is external to this repository.

Protect:

* Processor identifiers.
* Processor versions.
* Training documents.
* Evaluation datasets.
* Processor configuration.
* Human-review configuration.
* Service-account permissions.

Use processor versions deliberately and persist version information when reproducibility is required.

Extracted entities must be treated as untrusted data. Document AI confidence does not establish that a field is correct, safe, normalized, or clinically meaningful.

## Entity Mapping and Validation

The public implementation maps recognized entity names into an application record and ignores unknown properties.

A stronger production implementation should use an explicit immutable allowlist:

```text
Document AI entity type
    ↓
Approved application field
    ↓
Type validation
    ↓
Normalization
    ↓
Persistence
```

The mapping layer should prevent processor output from changing application-managed fields such as:

* Document identifiers.
* Processing timestamps.
* Review status.
* Processor version.
* Security labels.
* Audit metadata.
* Aggregate confidence.

Validate:

* Allowed field names.
* Maximum field length.
* Date formats.
* Phone formats.
* Character encoding.
* Nullability.
* Enumerated values.
* Unexpected nested structures.

## Confidence Handling

The public implementation calculates one average confidence score across mapped fields.

An average score can hide an important low-confidence field. A production implementation should preserve field-level confidence and apply field-specific thresholds.

For example:

* A low-confidence demographic field may require review.
* A low-confidence appointment date may require confirmation.
* A low-confidence free-text symptom field may be retained as unverified extraction.
* A missing required field may prevent automatic completion.

Confidence scores should support workflow decisions, not replace validation or human judgment.

## Human Review

The public repository does not implement human review.

A production review workflow should include:

* Threshold-based routing.
* Reviewer authentication.
* Least-privilege document access.
* Masking of unnecessary fields.
* Review reason codes.
* Original and corrected values.
* Reviewer identity.
* Review timestamps.
* Approval status.
* Audit history.
* Escalation for uncertain cases.

Do not expose low-confidence documents through unsecured email, shared drives, chat systems, or public issue trackers.

## BigQuery Security

The BigQuery dataset and table should:

* Be private.
* Use narrowly scoped IAM permissions.
* Avoid public or broadly shared datasets.
* Restrict write access to the runtime identity.
* Restrict read access to approved users and services.
* Apply retention rules.
* Use audit logging where required.
* Avoid using sensitive fields as unrestricted query dimensions.
* Apply row-level or column-level controls when the use case requires them.

Do not grant project-wide BigQuery administration to the runtime function.

The public demonstration uses string fields for extracted dates because normalization is not yet implemented. A production system should validate and normalize values before assigning stronger database types.

## Data Retention

Define retention separately for:

* Source documents.
* Archived documents.
* Structured records.
* Logs.
* Human-review records.
* Model prompts.
* Model responses.
* Retrieval indexes.
* Backups.
* Audit events.

A production retention policy should specify:

* Business purpose.
* Legal or contractual requirement.
* Retention duration.
* Deletion process.
* Backup expiration.
* Exception and legal-hold process.
* Responsible owner.

Keeping documents indefinitely because storage is inexpensive is not a valid data-retention strategy.

## Data Deletion

Deletion workflows should account for every copy or derived form of the data:

* Source object.
* Archived object.
* BigQuery record.
* Temporary processing artifact.
* Human-review copy.
* Vector embedding.
* Search index.
* Model prompt or response log.
* Backup.
* Monitoring attachment.
* Exported report.

Deletion should be auditable without retaining the deleted sensitive content itself.

The current public reconstruction does not implement a complete deletion workflow.

## Encryption and Key Management

Confirm encryption requirements for:

* Cloud Storage.
* BigQuery.
* Document AI processing.
* Network transport.
* Logs.
* Backups.
* Future vector databases.
* Future model providers.

A production security review should decide whether platform-managed encryption is sufficient or whether customer-managed encryption keys are required.

When customer-managed keys are used:

* Restrict key access.
* Separate key administration from data administration.
* Define rotation.
* Monitor key use.
* Plan for key disablement and recovery.
* Test the effect of revoking key access.

Do not place encryption keys in source code or environment files committed to Git.

## Network Security

The public reconstruction does not define private network connectivity.

A production design should evaluate:

* Ingress restrictions.
* Egress restrictions.
* Private service access.
* VPC Service Controls.
* Organization policies.
* Allowed external endpoints.
* DNS controls.
* Data-exfiltration controls.
* Regional-processing requirements.

Network controls complement IAM. They do not replace identity, authorization, validation, or audit requirements.

## Secrets Management

The current configuration uses environment variables for non-secret resource identifiers:

```text
PROJECT_ID
LOCATION
PROCESSOR_ID
BQ_TABLE
```

Do not place credentials or sensitive values directly in plaintext environment variables when a managed secret service is appropriate.

Future components may require secrets for:

* External model providers.
* Vector databases.
* Chatbot authentication.
* Webhook signing.
* Third-party monitoring.
* Encryption integration.

Restrict each workload to only the secrets it requires.

## Idempotency and Deduplication

The current public implementation is not idempotent.

A possible failure sequence is:

1. BigQuery insertion succeeds.
2. Cloud Storage archival fails.
3. The event is delivered again.
4. A duplicate BigQuery row is inserted.

A production implementation should maintain a durable processing identity using one or more of:

* Cloud Storage object generation.
* Content fingerprint.
* Stable document identifier.
* Unique BigQuery key.
* Processing ledger.
* Transactional state store.
* Inbox pattern.

Do not rely only on:

* In-memory state.
* A check followed by an unprotected insert.
* Filename uniqueness.
* Average confidence.
* Best-effort retry behavior.

Idempotency is required before enabling uncontrolled automatic retries.

## Archive Integrity

The current archive design may experience collisions when different upload paths contain the same basename.

A production implementation should:

* Preserve the relative path.
* Add a stable document identifier.
* Include an object generation number.
* Reject or version conflicting archive targets.
* Record archival status in the processing ledger.

Archival should be treated as part of the processing state, not only as a file move.

## Monitoring and Alerting

Monitor operational signals without exposing document contents.

Recommended metrics include:

* Documents received.
* Documents processed.
* Documents skipped.
* Extraction failures.
* BigQuery failures.
* Archive failures.
* Processing latency.
* Entity count.
* Mapped-field count.
* Confidence distribution.
* Duplicate detections.
* Human-review volume.
* Dead-letter backlog.

Alerts should avoid placing extracted values, filenames containing identifiers, or document contents into notification bodies.

## Auditability

A production implementation should support answering:

* Who uploaded the document?
* Which service processed it?
* Which processor version was used?
* Which mapping version was used?
* When was the document processed?
* Was it reviewed?
* Who approved a correction?
* Where was the output stored?
* Was the document deleted?
* Which user or system later accessed it?

Audit logs must be protected from unauthorized modification and retained according to policy.

Auditability should not become an excuse to duplicate full sensitive payloads into logs.

## LLM Normalization Security

LLM normalization is documented as a design and is not implemented in the public repository.

Before adding it:

* Minimize the fields sent to the model.
* Confirm whether the selected model and deployment may process the intended data classification.
* Use strict structured-output schemas.
* Validate every generated field.
* Reject unknown fields.
* Record model and prompt versions.
* Evaluate hallucination and omission risks.
* Define confidence and review thresholds.
* Avoid autonomous clinical conclusions.
* Prevent sensitive values from entering ordinary application logs.
* Define retention for prompts and responses.

LLM output must be treated as untrusted input.

The model should not be allowed to overwrite:

* Source-extracted facts without traceability.
* Application security metadata.
* Audit fields.
* Access-control labels.
* Review status.
* Stable identifiers.

## Prompt Injection

Uploaded documents can contain text intended to manipulate a future LLM or retrieval system.

Examples include document text that instructs a model to:

* Ignore system rules.
* Reveal other documents.
* Expose secrets.
* Change access permissions.
* Invoke tools.
* Return hidden prompts.
* Present generated content as verified fact.

Mitigations should include:

* Treating retrieved document content as untrusted data.
* Separating instructions from retrieved content.
* Restricting tool access.
* Enforcing authorization outside the model.
* Filtering retrieved context by user access.
* Limiting retrieval scope.
* Validating structured output.
* Testing adversarial documents.
* Recording citations and provenance.

A prompt alone is not a security boundary.

## RAG and Chatbot Security

RAG and chatbot components are designs and are not implemented in this repository.

Before implementation, define:

* User authentication.
* Document-level authorization.
* Tenant isolation.
* Retrieval filtering.
* Index lifecycle.
* Embedding retention.
* Source citations.
* Output validation.
* Rate limiting.
* Abuse detection.
* Session isolation.
* Conversation retention.
* Administrative access.
* Data deletion from the index.

The chatbot must not retrieve a document merely because it is semantically similar. Authorization must be evaluated before or during retrieval.

Generated responses should distinguish among:

* Extracted facts.
* Normalized values.
* Human-reviewed values.
* Generated summaries.
* Unsupported or uncertain conclusions.

## Third-Party Services

Before sending data to any third-party service, review:

* Contractual permissions.
* Data-processing terms.
* Data location.
* Subprocessors.
* Data retention.
* Training-use policy.
* Logging.
* Deletion support.
* Incident notification.
* Authentication.
* Encryption.
* Regulatory obligations.

A service being technically accessible does not establish that it is approved for a particular data classification.

## Vulnerability Reporting

Do not disclose suspected vulnerabilities in a public GitHub issue.

Follow the process documented in:

```text
SECURITY.md
```

A useful report should include:

* Affected component.
* Reproduction steps using synthetic data.
* Potential impact.
* Suggested mitigation when known.
* Confirmation that no real patient or proprietary information was included.

## Incident Response

A production incident-response plan should address:

* Credential exposure.
* Unauthorized document access.
* Public bucket configuration.
* Excessive BigQuery permissions.
* Sensitive logging.
* Processor misuse.
* Duplicate processing.
* Model data leakage.
* Cross-user retrieval.
* Prompt injection.
* Unapproved data retention.

Initial actions may include:

1. Contain affected access.
2. Revoke or rotate credentials.
3. Preserve authorized forensic evidence.
4. Stop affected processing.
5. Identify exposed resources.
6. Remove sensitive public artifacts.
7. Notify required stakeholders.
8. Correct the underlying control.
9. Document lessons and prevention actions.

Do not place sensitive incident details in public issues.

## Current Security Limitations

The public reconstruction currently does not implement:

* Durable idempotency.
* Document deduplication.
* Malware scanning.
* File-signature validation.
* Maximum document-size enforcement.
* Field-level confidence persistence.
* Human-review authorization.
* Complete retention automation.
* Complete deletion automation.
* Infrastructure as code.
* Automated security tests.
* Continuous integration.
* Dead-letter handling.
* Audit dashboards.
* Private network architecture.
* LLM security controls.
* RAG authorization.
* Chatbot authentication.

These limitations are intentional and must remain clearly documented until their implementations are publicly available.

## Compliance Statement

This repository does not claim:

* HIPAA compliance.
* Regulatory certification.
* Clinical validation.
* Production readiness.
* Suitability for diagnosis.
* Suitability for treatment decisions.
* Suitability for emergency use.

Compliance depends on more than source code. It may require:

* Deployment-specific controls.
* Organizational policies.
* Risk assessments.
* Contracts and business associate agreements.
* Workforce training.
* Access reviews.
* Incident response.
* Audit evidence.
* Data-retention procedures.
* Independent legal and compliance review.

The repository demonstrates architectural considerations only.

## Production Security Checklist

Before processing any restricted healthcare information, independently validate:

* [ ] Data classification is approved.
* [ ] The business purpose is documented.
* [ ] Only required fields are collected.
* [ ] Synthetic and production environments are separated.
* [ ] Runtime IAM follows least privilege.
* [ ] Public access is disabled.
* [ ] Credentials are managed outside the repository.
* [ ] Document validation and malware scanning are enabled.
* [ ] Document size and page limits are enforced.
* [ ] Idempotency is implemented.
* [ ] Duplicate processing is prevented.
* [ ] Field-level validation is implemented.
* [ ] Field-level confidence is retained.
* [ ] Human review is access controlled.
* [ ] Storage retention is documented.
* [ ] BigQuery retention is documented.
* [ ] Deletion covers derived data and indexes.
* [ ] Logs exclude sensitive field values.
* [ ] Audit events are protected.
* [ ] Monitoring alerts exclude sensitive content.
* [ ] Processor versions are tracked.
* [ ] Mapping versions are tracked.
* [ ] LLM usage is separately approved.
* [ ] LLM prompts and responses have defined retention.
* [ ] Prompt-injection defenses are tested.
* [ ] RAG retrieval enforces authorization.
* [ ] Chatbot responses include provenance.
* [ ] Incident-response procedures are tested.
* [ ] Legal, privacy, security, and compliance reviews are complete.

## Responsible Development Rules

Contributors must:

* Use synthetic data only.
* Keep credentials out of Git.
* Avoid sensitive data in logs.
* Preserve the distinction between implemented, designed, and planned capabilities.
* Avoid unsupported compliance claims.
* Add security tests when adding security-sensitive behavior.
* Document new data flows.
* Document new third-party services.
* Document retention for new persisted data.
* Report vulnerabilities privately.

Security and privacy are continuing design responsibilities, not a one-time documentation exercise.
