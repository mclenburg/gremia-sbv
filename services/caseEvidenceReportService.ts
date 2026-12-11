import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseAdapter } from './databaseService.js';
import { PersonalDataAuditLogService } from './auditLogService.js';
import {
  AUDIT_CONTENT_FINGERPRINT_FIELD,
  AUDIT_CONTENT_FINGERPRINT_VERSION,
  computeContentFingerprint,
} from './auditContentFingerprint.js';
import { AUDIT_CHAIN_ANCHOR_SUBJECT_TYPE } from './auditChainAnchorService.js';
import { createPdfDocument, legalRecordDocument, list, paragraph, section, table } from './documents/pdfDocumentRenderer.js';
import { OWNER_ONLY_FILE_MODE, restrictFileToOwner } from './secureFilePermissions.js';

export const CASE_EVIDENCE_EXPORT_PURPOSE = 'Fallnachweis exportiert';

/** Ergebnis des Vergleichs zwischen heutigem Inhalt und letztem protokolliertem Stand. */
export type CaseEvidenceRecordState = 'unchanged' | 'deviates' | 'not_fingerprinted';

export interface CaseEvidenceRecord {
  number: number;
  kindLabel: string;
  title: string;
  createdAt: string;
  lastLoggedAt?: string;
  loggedChangeCount: number;
  currentFingerprint: string;
  loggedFingerprint?: string;
  state: CaseEvidenceRecordState;
}

export interface CaseEvidenceEvent {
  sequence: number;
  occurredAt: string;
  actionLabel: string;
  kindLabel: string;
  recordNumber?: number;
  purpose: string;
  contentFingerprint?: string;
  entryHash: string;
}

export interface CaseEvidenceAnchor {
  recordedAt: string;
  sequence: number;
  entryHash: string;
}

export interface CaseEvidenceReport {
  caseNumber: string;
  openedAt: string;
  generatedAt: string;
  chain: { ok: boolean; checked: number; lastSequence: number; latestHash: string; issueCount: number; firstBrokenSequence?: number };
  records: CaseEvidenceRecord[];
  events: CaseEvidenceEvent[];
  anchors: CaseEvidenceAnchor[];
}

interface RecordSource {
  subjectType: string;
  kindLabel: string;
  sql: string;
}

/** Fachliche Datensätze einer Fallakte, deren Inhalt per Fingerabdruck belegt wird. */
const RECORD_SOURCES: readonly RecordSource[] = [
  { subjectType: 'case', kindLabel: 'Fallakte', sql: "SELECT id, created_at, 'Fallakte' AS title FROM cases WHERE id = ?" },
  { subjectType: 'case_note', kindLabel: 'Gesprächsnotiz', sql: 'SELECT id, created_at, title FROM case_notes WHERE case_id = ? ORDER BY created_at, id' },
  { subjectType: 'case_document', kindLabel: 'Dokument', sql: 'SELECT id, created_at, COALESCE(display_title, filename) AS title FROM case_documents WHERE case_id = ? ORDER BY created_at, id' },
  { subjectType: 'termination_hearing', kindLabel: 'Kündigungsanhörung', sql: "SELECT id, created_at, 'Kündigungsanhörung' AS title FROM termination_hearings WHERE case_id = ? ORDER BY created_at, id" },
  { subjectType: 'bem_process', kindLabel: 'BEM-Verfahren', sql: 'SELECT id, created_at, title FROM bem_processes WHERE case_id = ? ORDER BY created_at, id' },
  { subjectType: 'prevention_process', kindLabel: 'Präventionsverfahren', sql: "SELECT id, created_at, 'Präventionsverfahren' AS title FROM prevention_processes WHERE case_id = ? ORDER BY created_at, id" },
  { subjectType: 'equalization_process', kindLabel: 'Gleichstellung/GdB', sql: "SELECT id, created_at, 'Gleichstellung/GdB' AS title FROM equalization_processes WHERE case_id = ? ORDER BY created_at, id" },
];

const SUBJECT_LABELS: Readonly<Record<string, string>> = {
  ...Object.fromEntries(RECORD_SOURCES.map((source) => [source.subjectType, source.kindLabel])),
  case_measure: 'Maßnahme',
  measure_lifecycle: 'Maßnahmenstatus',
  deadline: 'Frist',
  case_note_link: 'Notizbezug',
  case_person_binding: 'Personenzuordnung',
  case_legal_reference: 'Rechtsnorm',
  case_external_reference: 'Externer Bezug',
  privacy_review: 'Datenschutzprüfung',
  generated_document: 'Erzeugtes Dokument',
};

const ACTION_LABELS: Readonly<Record<string, string>> = {
  create: 'angelegt',
  update: 'geändert',
  delete: 'gelöscht',
  import: 'übernommen',
  export: 'exportiert',
  anonymize: 'anonymisiert',
  restore: 'wiederhergestellt',
  backup: 'gesichert',
};

const READ_ACTIONS = new Set(['read', 'search', 'open']);

interface AuditRow {
  sequence: number;
  occurred_at: string;
  action: string;
  subject_type: string;
  subject_id: string | null;
  purpose: string;
  metadata_json: string;
  entry_hash: string;
  previous_hash: string;
}

function fingerprintOf(metadataJson: string): string | undefined {
  try {
    const value = (JSON.parse(metadataJson) as Record<string, unknown>)[AUDIT_CONTENT_FINGERPRINT_FIELD];
    return typeof value === 'string' ? value : undefined;
  } catch {
    // Unlesbare Metadaten werden bereits durch die Kettenprüfung als Auffälligkeit gemeldet.
    return undefined;
  }
}

export class CaseEvidenceReportService {
  constructor(private readonly database: DatabaseAdapter) {}

  async build(caseId: string, now = new Date()): Promise<CaseEvidenceReport> {
    const caseRow = this.database.prepare<{ case_number: string; opened_at: string }>(
      'SELECT case_number, opened_at FROM cases WHERE id = ?',
    ).get(caseId);
    if (!caseRow) throw new Error('Fallakte nicht gefunden.');

    const chain = await new PersonalDataAuditLogService(this.database).verifyChainInBatches();
    const auditRows = this.database.prepare<AuditRow>(`
      SELECT sequence, occurred_at, action, subject_type, subject_id, purpose, metadata_json, entry_hash, previous_hash
      FROM personal_data_audit_log WHERE case_id = ? ORDER BY sequence ASC
    `).all(caseId);

    const records: CaseEvidenceRecord[] = [];
    const recordNumbers = new Map<string, number>();
    for (const source of RECORD_SOURCES) {
      const rows = this.database.prepare<{ id: string; created_at: string; title: string | null }>(source.sql).all(caseId);
      for (const row of rows) {
        const number = records.length + 1;
        recordNumbers.set(`${source.subjectType}:${row.id}`, number);
        const writes = this.database.prepare<AuditRow>(`
          SELECT sequence, occurred_at, action, metadata_json FROM personal_data_audit_log
          WHERE subject_type = ? AND subject_id = ? AND action NOT IN ('read', 'search', 'open', 'export')
          ORDER BY sequence ASC
        `).all(source.subjectType, row.id);
        const logged = [...writes].reverse().map((entry) => ({ entry, fingerprint: fingerprintOf(entry.metadata_json) }))
          .find((candidate) => candidate.fingerprint);
        const currentFingerprint = computeContentFingerprint(this.database, source.subjectType, row.id) ?? '';
        records.push({
          number,
          kindLabel: source.kindLabel,
          title: row.title?.trim() || source.kindLabel,
          createdAt: row.created_at,
          lastLoggedAt: writes.at(-1)?.occurred_at,
          loggedChangeCount: writes.length,
          currentFingerprint,
          loggedFingerprint: logged?.fingerprint,
          state: !logged ? 'not_fingerprinted' : logged.fingerprint === currentFingerprint ? 'unchanged' : 'deviates',
        });
      }
    }

    const events = auditRows
      .filter((row) => !READ_ACTIONS.has(row.action))
      .map((row): CaseEvidenceEvent => ({
        sequence: Number(row.sequence),
        occurredAt: row.occurred_at,
        actionLabel: ACTION_LABELS[row.action] ?? row.action,
        kindLabel: SUBJECT_LABELS[row.subject_type] ?? 'Sonstiger Eintrag',
        recordNumber: row.subject_id ? recordNumbers.get(`${row.subject_type}:${row.subject_id}`) : undefined,
        purpose: row.purpose,
        contentFingerprint: fingerprintOf(row.metadata_json),
        entryHash: row.entry_hash,
      }));

    const anchors = this.database.prepare<AuditRow>(`
      SELECT sequence, occurred_at, previous_hash FROM personal_data_audit_log
      WHERE subject_type = ? ORDER BY sequence ASC
    `).all(AUDIT_CHAIN_ANCHOR_SUBJECT_TYPE).map((row) => ({
      recordedAt: row.occurred_at,
      sequence: Number(row.sequence) - 1,
      entryHash: row.previous_hash,
    }));

    return {
      caseNumber: caseRow.case_number,
      openedAt: caseRow.opened_at,
      generatedAt: now.toISOString(),
      chain: {
        ok: chain.ok,
        checked: chain.checked,
        lastSequence: chain.lastSequence ?? 0,
        latestHash: chain.latestHash,
        issueCount: chain.issues.length,
        firstBrokenSequence: chain.firstBrokenSequence,
      },
      records,
      events,
      anchors,
    };
  }

  async exportPdf(caseId: string, targetPath: string): Promise<{ exported: boolean; filePath: string }> {
    const report = await this.build(caseId);
    const pdf = await renderCaseEvidencePdf(report);
    await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.promises.writeFile(targetPath, pdf, { mode: OWNER_ONLY_FILE_MODE });
    await restrictFileToOwner(targetPath);
    new PersonalDataAuditLogService(this.database).append({
      action: 'export', subjectType: 'case', subjectId: caseId, caseId, purpose: CASE_EVIDENCE_EXPORT_PURPOSE,
    });
    return { exported: true, filePath: targetPath };
  }
}

const BERLIN_DATE_TIME = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

export function formatEvidenceTimestamp(value?: string): string {
  if (!value) return '—';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : `${BERLIN_DATE_TIME.format(date)} Uhr`;
}

const STATE_LABELS: Readonly<Record<CaseEvidenceRecordState, string>> = {
  unchanged: 'unverändert',
  deviates: 'abweichend',
  not_fingerprinted: 'ohne Fingerabdruck',
};

/** Ältere Zweckangaben nutzen interne Typnamen; im Nachweis stehen sie in Klartext. */
export function evidencePurposeLabel(purpose: string): string {
  return purpose.replace(/^([a-z_]+) (angelegt|geändert)$/, (match, subjectType: string, verb: string) =>
    SUBJECT_LABELS[subjectType] ? `${SUBJECT_LABELS[subjectType]} ${verb}` : match);
}

export function renderCaseEvidencePdf(report: CaseEvidenceReport): Promise<Buffer> {
  const chainText = report.chain.ok
    ? `Die gesamte Protokollkette (${report.chain.checked} Einträge) wurde bei der Erstellung geprüft: lückenlos, keine nachträgliche Veränderung erkannt.`
    : `Die Prüfung der Protokollkette hat ${report.chain.issueCount} Auffälligkeit(en) ergeben (erste bei Eintrag ${report.chain.firstBrokenSequence ?? '—'}). Die Angaben dieses Nachweises sind nur eingeschränkt belastbar.`;
  const deviating = report.records.filter((record) => record.state === 'deviates').length;
  const fingerprinted = report.records.filter((record) => record.state !== 'not_fingerprinted').length;
  return createPdfDocument(legalRecordDocument(
    `Nachweis zur Fallakte ${report.caseNumber}`,
    `Erstellt am ${formatEvidenceTimestamp(report.generatedAt)}`,
    'Vertraulich – Nachweis aus dem Protokoll der Schwerbehindertenvertretung',
    [
      section('Zusammenfassung', [
        paragraph(`Fallakte ${report.caseNumber}, angelegt am ${formatEvidenceTimestamp(report.openedAt)}.`),
        paragraph(chainText),
        paragraph(`Stand der Protokollkette bei Erstellung: Eintrag ${report.chain.lastSequence}, Prüfwert ${report.chain.latestHash}.`),
        paragraph(deviating === 0
          ? `Alle ${fingerprinted} Datensätze mit Fingerabdruck entsprechen inhaltlich ihrem zuletzt protokollierten Stand.`
          : `${deviating} von ${fingerprinted} Datensätzen mit Fingerabdruck weichen von ihrem zuletzt protokollierten Stand ab.`),
      ]),
      section('Datensätze der Fallakte', [
        table(
          ['Nr.', 'Art', 'Bezeichnung', 'Angelegt', 'Letzte protokollierte Änderung', 'Änderungen', 'Inhalt'],
          report.records.map((record) => [
            record.number, record.kindLabel, record.title, formatEvidenceTimestamp(record.createdAt),
            formatEvidenceTimestamp(record.lastLoggedAt), record.loggedChangeCount, STATE_LABELS[record.state],
          ]),
          'Die Fallakte enthält keine Datensätze.',
        ),
        list([
          'unverändert: Der heutige Inhalt entspricht dem zuletzt in der Protokollkette festgehaltenen Stand.',
          'abweichend: Der Inhalt wurde nach der letzten protokollierten Änderung verändert, ohne dass dies protokolliert wurde.',
          'ohne Fingerabdruck: Datensatz aus der Zeit vor Einführung des Fingerabdrucks oder unverändert aus einer Übergabe übernommen.',
        ]),
        table(
          ['Nr.', 'Fingerabdruck heute (SHA-256)'],
          report.records.map((record) => [record.number, record.currentFingerprint]),
        ),
      ]),
      section('Protokollierte Vorgänge', [
        table(
          ['Eintrag', 'Zeitpunkt', 'Vorgang', 'Datensatz', 'Zweck'],
          report.events.map((event) => [
            event.sequence, formatEvidenceTimestamp(event.occurredAt), `${event.kindLabel} ${event.actionLabel}`,
            event.recordNumber ? `Nr. ${event.recordNumber}` : '—', evidencePurposeLabel(event.purpose),
          ]),
          'Zu dieser Fallakte sind keine schreibenden Vorgänge protokolliert.',
        ),
        table(
          ['Eintrag', 'Prüfwert des Eintrags', 'Protokollierter Fingerabdruck'],
          report.events.map((event) => [event.sequence, event.entryHash, event.contentFingerprint ?? '—']),
        ),
      ]),
      section('Festgehaltene Kettenstände', [
        report.anchors.length
          ? table(['Festgehalten am', 'Eintrag', 'Prüfwert'], report.anchors.map((anchor) => [
            formatEvidenceTimestamp(anchor.recordedAt), anchor.sequence, anchor.entryHash,
          ]))
          : paragraph('Bisher wurde kein Kettenstand außerhalb der Anwendung festgehalten.'),
      ]),
      section('So lässt sich der Nachweis prüfen', [
        list([
          'Jeder Protokolleintrag enthält den Prüfwert (SHA-256) seines Vorgängers. Wird ein früherer Eintrag verändert, entfernt oder eingefügt, passen alle folgenden Prüfwerte nicht mehr.',
          `Der Fingerabdruck ist ein SHA-256 über die fachlichen Inhaltsfelder des Datensatzes (Verfahren Version ${AUDIT_CONTENT_FINGERPRINT_VERSION}). Er wird bei jeder Änderung über die Anwendung in die Protokollkette aufgenommen. Stimmt der heutige Fingerabdruck mit dem protokollierten überein, ist der Inhalt seit dieser Änderung unverändert.`,
          'Festgehaltene Kettenstände wurden außerhalb der Anwendung (Ausdruck oder E-Mail) aufbewahrt. Stimmt der dort notierte Prüfwert mit dem hier genannten Eintrag überein, wurde die Kette bis zu diesem Zeitpunkt nachträglich nicht neu aufgebaut.',
          'Lesezugriffe sind in diesem Nachweis nicht aufgeführt. Der Nachweis enthält keine Inhalte von Notizen oder Dokumenten, nur deren Bezeichnung.',
        ]),
      ]),
    ],
  ));
}
