import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { PersonalDataAuditLogService } from '../../../services/auditLogService';
import { computeContentFingerprint } from '../../../services/auditContentFingerprint';
import { CaseService } from '../../../services/caseService';
import type { DatabaseAdapter } from '../../../services/databaseService';
import { MigrationService } from '../../../services/migrationService';
import { TerminationService } from '../../../services/terminationService';
import { openTestDatabase } from '../../helpers/openTestDatabase';

let db: DatabaseAdapter;

beforeEach(async () => {
  db = await openTestDatabase();
  new MigrationService(db, path.resolve('database/schema.sql'), path.resolve('database/migrations')).migrate();
  const now = '2026-12-01T09:00:00.000Z';
  db.prepare(`INSERT INTO cases (id, case_number, display_name, category, opened_at, created_at, updated_at)
    VALUES ('case-1', 'SBV-2026-020', 'Nachweisfall', 'sonstiges', ?, ?, ?)`).run(now, now, now);
});

afterEach(() => db.close());

function latestFingerprint(subjectType: string, subjectId: string): string | undefined {
  // Lesezugriffe tragen keinen Fingerabdruck; maßgeblich ist das letzte schreibende Ereignis.
  return new PersonalDataAuditLogService(db).listForSubject(subjectType, subjectId)
    .map((entry) => JSON.parse(entry.metadataJson).contentSha256 as string | undefined)
    .find(Boolean);
}

describe('Inhalts-Fingerabdruck im Audit-Log', () => {
  it('hält den Inhalt einer Gesprächsnotiz beim Anlegen und Ändern in der Hash-Kette fest', async () => {
    const cases = new CaseService(() => db);
    const note = await cases.createNote({ caseId: 'case-1', title: 'Gespräch', noteType: 'gespraech', content: 'Erstgespräch zur Arbeitsplatzsituation' });
    const created = latestFingerprint('case_note', note.id);
    expect(created).toMatch(/^[0-9a-f]{64}$/);
    expect(created).toBe(computeContentFingerprint(db, 'case_note', note.id));

    await cases.updateNote(note.id, { title: 'Gespräch', noteType: 'gespraech', content: 'Erstgespräch, Ergebnis ergänzt' });
    const updated = latestFingerprint('case_note', note.id);
    expect(updated).not.toBe(created);
    expect(updated).toBe(computeContentFingerprint(db, 'case_note', note.id));
    expect(new PersonalDataAuditLogService(db).verifyChain()).toMatchObject({ ok: true, issues: [] });
  });

  it('erkennt eine Inhaltsänderung an der Anwendung vorbei', async () => {
    const note = await new CaseService(() => db).createNote({ caseId: 'case-1', title: 'Gespräch', noteType: 'gespraech', content: 'Ursprünglicher Inhalt' });
    const logged = latestFingerprint('case_note', note.id);

    db.prepare("UPDATE case_notes SET content = 'Nachträglich verändert' WHERE id = ?").run(note.id);

    expect(computeContentFingerprint(db, 'case_note', note.id)).not.toBe(logged);
  });

  it('bleibt bei rein technischen Aktualisierungen stabil', () => {
    const termination = new TerminationService(db);
    const hearing = termination.create({ caseId: 'case-1', employerReason: 'Betriebsbedingt' });
    const logged = latestFingerprint('termination_hearing', hearing.id);
    expect(logged).toBe(computeContentFingerprint(db, 'termination_hearing', hearing.id));

    db.prepare("UPDATE termination_hearings SET updated_at = '2027-01-01T00:00:00.000Z', handover_status = 'closed' WHERE id = ?").run(hearing.id);

    expect(computeContentFingerprint(db, 'termination_hearing', hearing.id)).toBe(logged);
  });

  it('übernimmt keinen vom Aufrufer vorgegebenen Fingerabdruck', () => {
    const forged = 'a'.repeat(64);
    const entry = new PersonalDataAuditLogService(db).append({
      action: 'read', subjectType: 'case_note', subjectId: 'unbekannt', caseId: 'case-1', purpose: 'Fallnotiz anzeigen',
      metadata: { contentSha256: forged },
    });
    expect(JSON.parse(entry.metadataJson).contentSha256).toBeUndefined();
  });
});
