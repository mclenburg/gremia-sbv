import fs from 'node:fs';
import path from 'node:path';
import type { DatabaseAdapter } from './databaseService.js';
import { PersonalDataAuditLogService } from './auditLogService.js';
import { PERSONAL_DATA_AUDIT_GENESIS_HASH } from './auditHashChain.js';
import { createPdfDocument, legalRecordDocument, list, paragraph, section, spacer } from './documents/pdfDocumentRenderer.js';
import { OWNER_ONLY_FILE_MODE, restrictFileToOwner } from './secureFilePermissions.js';

export const AUDIT_CHAIN_ANCHOR_SUBJECT_TYPE = 'audit_chain_anchor' as const;
export const AUDIT_CHAIN_ANCHOR_PURPOSE = 'Audit-Kettenstand festgehalten';

export interface AuditChainAnchor {
  sequence: number;
  entryHash: string;
  recordedAt: string;
}

const BERLIN_DATE_TIME = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit',
});

/**
 * Hält den aktuellen Kopf der Audit-Kette als kurzes Dokument fest, das
 * außerhalb der Anwendung (Ausdruck, E-Mail an sich selbst) aufbewahrt wird.
 * Ein späterer Neuaufbau der Kette fiele dann am abweichenden Prüfwert auf.
 *
 * Der Vorgang selbst wird als nächster Eintrag protokolliert; dessen
 * Vorgänger-Prüfwert ist genau der festgehaltene Stand.
 */
export class AuditChainAnchorService {
  constructor(private readonly database: DatabaseAdapter) {}

  async exportPdf(targetPath: string, now = new Date()): Promise<AuditChainAnchor & { exported: boolean; filePath: string }> {
    const audit = new PersonalDataAuditLogService(this.database);
    const status = await audit.verifyChainInBatches();
    if (!status.ok) {
      throw new Error('Die Protokollkette weist Auffälligkeiten auf. Ein Kettenstand wird erst nach Klärung festgehalten.');
    }
    const head = this.database.prepare<{ sequence: number; entry_hash: string }>(
      'SELECT sequence, entry_hash FROM personal_data_audit_log ORDER BY sequence DESC LIMIT 1',
    ).get();
    const anchor: AuditChainAnchor = {
      sequence: Number(head?.sequence ?? 0),
      entryHash: head?.entry_hash ?? PERSONAL_DATA_AUDIT_GENESIS_HASH,
      recordedAt: now.toISOString(),
    };
    const pdf = await renderAuditChainAnchorPdf(anchor);
    await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.promises.writeFile(targetPath, pdf, { mode: OWNER_ONLY_FILE_MODE });
    await restrictFileToOwner(targetPath);
    const event = audit.append({ action: 'export', subjectType: AUDIT_CHAIN_ANCHOR_SUBJECT_TYPE, purpose: AUDIT_CHAIN_ANCHOR_PURPOSE });
    if (event.previousHash !== anchor.entryHash) {
      throw new Error('Die Protokollkette hat sich während des Festhaltens verändert. Bitte erneut festhalten.');
    }
    return { ...anchor, exported: true, filePath: targetPath };
  }
}

export function renderAuditChainAnchorPdf(anchor: AuditChainAnchor): Promise<Buffer> {
  const recordedAt = `${BERLIN_DATE_TIME.format(new Date(anchor.recordedAt))} Uhr`;
  return createPdfDocument(legalRecordDocument(
    'Festgehaltener Stand des SBV-Protokolls',
    `Festgehalten am ${recordedAt}`,
    'Zur Aufbewahrung außerhalb von Gremia.SBV',
    [
      section('Kettenstand', [
        paragraph(`Letzter Protokolleintrag: ${anchor.sequence}`),
        paragraph(`Prüfwert (SHA-256): ${anchor.entryHash}`),
      ]),
      section('Wozu dieses Blatt dient', [
        list([
          'Bitte ausdrucken und zu den Unterlagen der Schwerbehindertenvertretung nehmen oder per E-Mail an ein eigenes Postfach senden. Das Blatt enthält keine personenbezogenen Daten.',
          'Ein späterer Nachweis aus Gremia.SBV muss für denselben Eintrag denselben Prüfwert ausweisen. So lässt sich zeigen, dass das Protokoll seit diesem Zeitpunkt nicht neu aufgebaut wurde.',
          'Empfohlen: regelmäßig, etwa monatlich oder vor einer Amtsübergabe, einen Stand festhalten.',
        ]),
      ]),
      spacer(24),
      paragraph(`Ort, Datum, Unterschrift: ________________________________`),
    ],
  ));
}
