import { createHash } from 'node:crypto';
import type { DatabaseAdapter } from './databaseService.js';
import { stableStringify } from './auditHashChain.js';

/**
 * Inhalts-Fingerabdruck für protokollierte Änderungen.
 *
 * Zu jedem schreibenden Audit-Ereignis wird ein SHA-256 über den fachlichen
 * Inhalt des betroffenen Datensatzes in die Hash-Kette aufgenommen. Damit lässt
 * sich später belegen, dass der heutige Inhalt einer Notiz, eines Dokuments
 * oder eines Verfahrens dem zuletzt protokollierten Stand entspricht.
 *
 * Die Spalten sind bewusst fest aufgezählt: Neue Spalten aus späteren
 * Migrationen und rein technische Felder (Suchindex, OCR, Übergabestatus,
 * updated_at) verändern einen einmal protokollierten Fingerabdruck nicht.
 * Wer eine Liste erweitert, muss AUDIT_CONTENT_FINGERPRINT_VERSION erhöhen.
 */
export const AUDIT_CONTENT_FINGERPRINT_VERSION = 1 as const;
export const AUDIT_CONTENT_FINGERPRINT_FIELD = 'contentSha256' as const;
export const AUDIT_CONTENT_FINGERPRINT_PATTERN = /^[0-9a-f]{64}$/;

interface FingerprintSource {
  table: string;
  key: string;
  columns: readonly string[];
}

const FINGERPRINT_SOURCES: Readonly<Record<string, FingerprintSource>> = {
  case: {
    table: 'cases',
    key: 'id',
    columns: ['case_number', 'category', 'opened_at', 'created_at'],
  },
  case_note: {
    table: 'case_notes',
    key: 'id',
    columns: ['case_id', 'title', 'note_date', 'note_type', 'participants', 'content', 'next_steps', 'contains_health_data', 'confidential_level', 'created_at'],
  },
  case_document: {
    table: 'case_documents',
    key: 'id',
    columns: ['case_id', 'filename', 'display_title', 'mime_type', 'sha256', 'size_bytes', 'created_at'],
  },
  termination_hearing: {
    table: 'termination_hearings',
    key: 'id',
    columns: ['case_id', 'status', 'termination_type', 'protection_status', 'received_at', 'employer_deadline_at', 'sbv_statement_due_at', 'works_council_hearing_at', 'integration_office_requested_at', 'integration_office_decision_at', 'integration_office_decision', 'employer_reason', 'missing_information', 'sbv_assessment', 'statement', 'created_at'],
  },
  bem_process: {
    table: 'bem_processes',
    key: 'id',
    columns: ['case_id', 'status', 'title', 'trigger_type', 'trigger_description', 'sickness_days_twelve_months', 'bem_offered_at', 'response_due_at', 'employee_response', 'employee_response_at', 'privacy_notice_at', 'consent_scope', 'consent_withdrawn_at', 'data_retention_note', 'first_meeting_at', 'participants', 'measures', 'measure_owners', 'next_review_at', 'result', 'completion_reason', 'confidential_notes', 'created_at'],
  },
  prevention_process: {
    table: 'prevention_processes',
    key: 'id',
    columns: ['case_id', 'status', 'first_knowledge_at', 'requested_at', 'employer_response_due_at', 'employer_responded_at', 'integration_office_involved_at', 'difficulty_type', 'risk_type', 'person_status', 'hazard_description', 'employer_request_summary', 'measures', 'result', 'next_review_at', 'created_at'],
  },
  equalization_process: {
    table: 'equalization_processes',
    key: 'id',
    columns: ['case_id', 'application_status', 'agency_reference', 'application_submitted_at', 'decision_received_at', 'objection_due_at', 'outcome', 'notes', 'created_at'],
  },
};

/** Audit-Aktionen, nach denen der Datensatz einen neuen fachlichen Stand hat. */
export const AUDIT_CONTENT_WRITE_ACTIONS: ReadonlySet<string> = new Set(['create', 'update', 'import', 'restore', 'anonymize']);

export function supportsContentFingerprint(subjectType: string): boolean {
  return Object.prototype.hasOwnProperty.call(FINGERPRINT_SOURCES, subjectType);
}

export function fingerprintPayload(subjectType: string, row: Record<string, unknown>): string {
  const source = FINGERPRINT_SOURCES[subjectType];
  if (!source) throw new Error(`Für diesen Datensatztyp gibt es keinen Inhalts-Fingerabdruck: ${subjectType}`);
  const content: Record<string, unknown> = {};
  for (const column of source.columns) content[column] = normalizeValue(row[column]);
  return stableStringify({ fingerprintVersion: AUDIT_CONTENT_FINGERPRINT_VERSION, subjectType, content });
}

function normalizeValue(value: unknown): string | number | null {
  if (value === undefined || value === null) return null;
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'number' || typeof value === 'string') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  return String(value);
}

/**
 * Liefert den Fingerabdruck des aktuellen Inhalts oder `undefined`, wenn der
 * Typ nicht unterstützt wird oder der Datensatz (z. B. nach Löschung) fehlt.
 */
export function computeContentFingerprint(database: DatabaseAdapter, subjectType: string, subjectId: string): string | undefined {
  const source = FINGERPRINT_SOURCES[subjectType];
  if (!source) return undefined;
  const row = database
    .prepare<Record<string, unknown>>(`SELECT ${source.columns.join(', ')} FROM ${source.table} WHERE ${source.key} = ?`)
    .get(subjectId);
  if (!row) return undefined;
  return createHash('sha256').update(fingerprintPayload(subjectType, row), 'utf8').digest('hex');
}
