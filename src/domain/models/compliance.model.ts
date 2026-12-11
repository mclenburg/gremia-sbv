import type { PersonalDataAuditChainStatus } from './audit.model';

export type ComplianceDocumentType =
  | 'toms'
  | 'vvt'
  | 'dsfa'
  | 'dsgvo_bdsg_matrix'
  | 'retention_schedule'
  | 'data_subject_rights'
  | 'data_protection_notice'
  | 'export_policy'
  | 'dsb_it_security_approval'
  | 'data_protection_status'
  | 'dsar_response';

export interface ComplianceDocument {
  type: ComplianceDocumentType;
  title: string;
  description: string;
  filename: string;
  body: string;
  generatedAt: string;
}

export interface ComplianceDocumentDescriptor {
  type: ComplianceDocumentType;
  title: string;
  description: string;
  buttonLabel: string;
}

export interface DataProtectionNoticeInput {
  responsibleEntity: string;
  responsibleContact: string;
  sbvContact: string;
  privacyOfficerContact: string;
  legalBasis: string;
  dataSources: string;
  recipients: string;
  retention: string;
  thirdCountryTransfers: string;
  supervisoryAuthority: string;
  issueDate: string;
}


export interface DataSubjectAccessPrefillPerson {
  id: string;
  displayName: string;
  recordKind?: string;
  personnelNumber?: string;
  workEmail?: string;
  organizationalUnit?: string;
  location?: string;
  protectionStatus?: string;
  employmentState?: string;
  lifecycleState?: string;
  statusValidFrom?: string;
  statusValidUntil?: string;
  evidenceCheckedAt?: string;
  retentionReviewAt?: string;
  anonymizedAt?: string;
}

export interface DataSubjectAccessPrefillCase {
  id: string;
  caseNumber: string;
  displayName: string;
  category: string;
  status: string;
  priority: string;
  openedAt: string;
  closedAt?: string;
  privacyReviewRequired?: boolean;
}

export interface DataSubjectAccessPrefillDeadline {
  id: string;
  title: string;
  processType: string;
  deadlineType: string;
  status: string;
  severity: string;
  dueAt: string;
  caseId?: string;
  measureId?: string;
  legalBasis?: string;
}

export interface DataSubjectAccessPrefillMeasure {
  id: string;
  caseId: string;
  type: string;
  title: string;
  status: string;
  riskLevel: string;
  openedAt: string;
  dueAt?: string;
  closedAt?: string;
  requiresFollowUp?: boolean;
}

export interface DataSubjectAccessPrefillImportRun {
  id: string;
  sourceFileName: string;
  importedAt: string;
  action: string;
  changedFields: string[];
}

export interface DataSubjectAccessPrefillLifecycleEvent {
  id: string;
  occurredAt: string;
  action: string;
  subjectType: string;
  subjectId?: string;
  caseId?: string;
  purpose: string;
}

export type DataSubjectAccessReleaseMode =
  | 'direct_summary'
  | 'review_required'
  | 'metadata_only';

export type DataSubjectAccessSourceStatus =
  | 'found'
  | 'none'
  | 'not_available';

export interface DataSubjectAccessSourceInventoryItem {
  id: string;
  module: string;
  label: string;
  status: DataSubjectAccessSourceStatus;
  foundCount: number;
  dataCategories: string[];
  purposes: string[];
  recipients: string[];
  retentionRule: string;
  origin: string;
  releaseMode: DataSubjectAccessReleaseMode;
  reviewNote?: string;
}

export interface DataSubjectAccessPrefillFreeTextMatch {
  id: string;
  sourceType: string;
  sourceLabel: string;
  title: string;
  caseId?: string;
  caseNumber?: string;
  occurredAt?: string;
  matchedTerms: string[];
  matchKind: 'name_or_reference' | 'linked_case';
  excerpt: string;
  requiresManualReview: boolean;
}

export interface DataSubjectAccessReviewItem {
  id: string;
  sourceId: string;
  sourceLabel: string;
  title: string;
  caseReference?: string;
  recommendation:
    | 'include_summary'
    | 'redact_before_release'
    | 'metadata_only'
    | 'exclude_third_party';
  reason: string;
  excerpt?: string;
}

export interface DataSubjectAccessPrefill {
  generatedAt: string;
  matchReason: string;
  persons: DataSubjectAccessPrefillPerson[];
  cases: DataSubjectAccessPrefillCase[];
  deadlines: DataSubjectAccessPrefillDeadline[];
  measures: DataSubjectAccessPrefillMeasure[];
  importRuns: DataSubjectAccessPrefillImportRun[];
  lifecycleEvents: DataSubjectAccessPrefillLifecycleEvent[];
  freeTextMatches: DataSubjectAccessPrefillFreeTextMatch[];
  sourceInventory: DataSubjectAccessSourceInventoryItem[];
  reviewItems: DataSubjectAccessReviewItem[];
}

export type DataSubjectAccessPrivacyContactRole =
  | 'data_protection_officer'
  | 'responsible_entity'
  | 'unknown';

export interface DataSubjectAccessRequestInput {
  requesterName: string;
  subjectPersonId?: string;
  requestReceivedAt: string;
  responseDueAt: string;
  caseReference: string;
  identityVerified: boolean;
  requestScope: string;
  preparedBy: string;
  responsibleEntity: string;
  privacyContactRole: DataSubjectAccessPrivacyContactRole;
  privacyContactName: string;
  privacyContactEmail: string;
  requestForwardedAt: string;
  sbvReviewCompleted: boolean;
  handedOverAt: string;
  handoverRecipient: string;
  prefill?: DataSubjectAccessPrefill;
}


export type ComplianceTechnicalStatusLevel = 'ok' | 'warning' | 'problem' | 'info';

export interface ComplianceTechnicalStatusItem {
  id: string;
  label: string;
  level: ComplianceTechnicalStatusLevel;
  summary: string;
  detail?: string;
}

export interface ComplianceManualCheckItem {
  id: string;
  label: string;
  summary: string;
  detail?: string;
}



/**
 * `verification: 'running'`: Die vollständige Prüfung nach dem Entsperren läuft noch;
 * bis dahin ist keine Auffälligkeit bekannt, aber auch nichts bestätigt.
 */
export type ComplianceAuditChainStatus = PersonalDataAuditChainStatus & { verification?: 'running' | 'verified' };

export interface ComplianceStatusOverview {
  generatedAt: string;
  technicalItems: ComplianceTechnicalStatusItem[];
  manualItems: ComplianceManualCheckItem[];
  nextTechnicalActions: string[];
  manualCheckSummary: string;
}

export interface ComplianceDatabaseIntegrityStatus {
  ok: boolean;
  schemaVersion: string;
  appliedSchemaVersion?: string;
  missingTables: string[];
  missingColumns: Record<string, string[]>;
  issueCount: number;
  issues: string[];
  repairRequired: boolean;
}

export type ComplianceSelfCheckStatus = 'ok' | 'warning' | 'problem';

export interface ComplianceSelfCheckItem {
  id: string;
  label: string;
  status: ComplianceSelfCheckStatus;
  summary: string;
  action?: string;
}

export interface ComplianceSelfCheckResult {
  generatedAt: string;
  score: number;
  status: ComplianceSelfCheckStatus;
  items: ComplianceSelfCheckItem[];
  nextActions: string[];
}

export type ComplianceIncidentCategory =
  | 'wrong_export'
  | 'lost_backup'
  | 'unauthorized_access_suspected'
  | 'wrong_recipient'
  | 'vault_integrity'
  | 'temporary_file'
  | 'other';

export type ComplianceIncidentRiskLevel = 'low' | 'medium' | 'high';
export type ComplianceIncidentStatus = 'open' | 'in_review' | 'reported' | 'closed';

export interface ComplianceIncidentRecord {
  id: string;
  occurredAt: string;
  discoveredAt: string;
  category: ComplianceIncidentCategory;
  riskLevel: ComplianceIncidentRiskLevel;
  status: ComplianceIncidentStatus;
  summary: string;
  affectedDataCategories: string;
  immediateMeasures: string;
  dsbNotifiedAt?: string;
  authorityNotificationChecked: boolean;
  dataSubjectsInformedAt?: string;
  closedAt?: string;
  lessonsLearned?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateComplianceIncidentInput {
  occurredAt: string;
  discoveredAt: string;
  category: ComplianceIncidentCategory;
  riskLevel: ComplianceIncidentRiskLevel;
  summary: string;
  affectedDataCategories?: string;
  immediateMeasures?: string;
}

export interface UpdateComplianceIncidentInput {
  status?: ComplianceIncidentStatus;
  riskLevel?: ComplianceIncidentRiskLevel;
  summary?: string;
  affectedDataCategories?: string;
  immediateMeasures?: string;
  dsbNotifiedAt?: string;
  authorityNotificationChecked?: boolean;
  dataSubjectsInformedAt?: string;
  closedAt?: string;
  lessonsLearned?: string;
}

/** Ergebnis von „Kettenstand festhalten“: der ausgedruckte bzw. versendete Stand der Audit-Kette. */
export type AuditChainAnchorExportResult =
  | { exported: false }
  | { exported: true; sequence: number; entryHash: string; recordedAt: string };

export interface MaintenanceReminder {
  /** Zeitpunkt der letzten Sicherung bzw. des letzten festgehaltenen Kettenstands. */
  lastAt?: string;
  /** Fachliche Änderungen seither. */
  uncoveredChanges: number;
  due: boolean;
}

export interface MaintenanceReminders {
  backup: MaintenanceReminder;
  chainAnchor: MaintenanceReminder;
}
