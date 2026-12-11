import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AuditChainAnchorService } from '../../../services/auditChainAnchorService';
import { PersonalDataAuditLogService } from '../../../services/auditLogService';
import { CaseEvidenceReportService } from '../../../services/caseEvidenceReportService';
import { CaseService } from '../../../services/caseService';
import type { DatabaseAdapter } from '../../../services/databaseService';
import { MigrationService } from '../../../services/migrationService';
import { TerminationService } from '../../../services/terminationService';
import { openTestDatabase } from '../../helpers/openTestDatabase';

let db: DatabaseAdapter;
let directory: string;

beforeEach(async () => {
  db = await openTestDatabase();
  new MigrationService(db, path.resolve('database/schema.sql'), path.resolve('database/migrations')).migrate();
  const now = '2026-12-01T09:00:00.000Z';
  db.prepare(`INSERT INTO cases (id, case_number, display_name, category, opened_at, created_at, updated_at)
    VALUES ('case-1', 'SBV-2026-030', 'Nachweisfall', 'sonstiges', ?, ?, ?)`).run(now, now, now);
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gremia-evidence-'));
});

afterEach(() => {
  db.close();
  fs.rmSync(directory, { recursive: true, force: true });
});

async function documentedCase() {
  const cases = new CaseService(() => db);
  const note = await cases.createNote({ caseId: 'case-1', title: 'Anhörung zur Versetzung', noteType: 'gespraech', content: 'Arbeitgeber hat nicht unterrichtet.' });
  await cases.updateNote(note.id, { title: 'Anhörung zur Versetzung', noteType: 'gespraech', content: 'Arbeitgeber hat nicht rechtzeitig unterrichtet.' });
  const hearing = new TerminationService(db).create({ caseId: 'case-1', employerReason: 'Betriebsbedingt' });
  return { note, hearing };
}

describe('Nachweis zur Fallakte', () => {
  it('belegt, dass Notizen und Verfahren ihrem zuletzt protokollierten Stand entsprechen', async () => {
    const { note, hearing } = await documentedCase();

    const report = await new CaseEvidenceReportService(db).build('case-1');

    expect(report.chain).toMatchObject({ ok: true, issueCount: 0 });
    const noteRecord = report.records.find((record) => record.kindLabel === 'Gesprächsnotiz');
    expect(noteRecord).toMatchObject({ title: 'Anhörung zur Versetzung', loggedChangeCount: 2, state: 'unchanged' });
    expect(report.records.find((record) => record.kindLabel === 'Kündigungsanhörung')).toMatchObject({ state: 'unchanged' });
    expect(report.events.filter((event) => event.recordNumber === noteRecord?.number).map((event) => event.actionLabel))
      .toEqual(['angelegt', 'geändert']);
    expect(report.events.some((event) => event.actionLabel === 'gelesen' || /anzeigen/i.test(event.purpose))).toBe(false);

    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain(note.id);
    expect(serialized).not.toContain(hearing.id);
    expect(serialized).not.toContain('rechtzeitig unterrichtet');
  });

  it('weist eine Inhaltsänderung an der Anwendung vorbei als Abweichung aus', async () => {
    const { note } = await documentedCase();
    db.prepare("UPDATE case_notes SET content = 'Arbeitgeber hat unterrichtet.' WHERE id = ?").run(note.id);

    const report = await new CaseEvidenceReportService(db).build('case-1');

    expect(report.records.find((record) => record.kindLabel === 'Gesprächsnotiz')?.state).toBe('deviates');
  });

  it('kennzeichnet Altbestand ohne protokollierten Fingerabdruck, statt ihn als unverändert auszugeben', async () => {
    db.prepare(`INSERT INTO case_notes (id, case_id, title, note_date, note_type, content, created_at, updated_at)
      VALUES ('legacy-note', 'case-1', 'Altnotiz', '2025-01-01T00:00:00.000Z', 'gespraech', 'Alt', '2025-01-01T00:00:00.000Z', '2025-01-01T00:00:00.000Z')`).run();

    const report = await new CaseEvidenceReportService(db).build('case-1');

    expect(report.records.find((record) => record.title === 'Altnotiz')).toMatchObject({ state: 'not_fingerprinted', loggedChangeCount: 0 });
  });

  it('meldet eine veränderte Protokollkette im Nachweis', async () => {
    await documentedCase();
    db.exec('DROP TRIGGER IF EXISTS personal_data_audit_no_update');
    db.prepare("UPDATE personal_data_audit_log SET purpose = 'Fallnotiz gelöscht' WHERE sequence = 2").run();

    const report = await new CaseEvidenceReportService(db).build('case-1');

    expect(report.chain.ok).toBe(false);
    expect(report.chain.issueCount).toBeGreaterThan(0);
  });

  it('exportiert den Nachweis als PDF und protokolliert den Export ohne neuen Inhaltsstand', async () => {
    await documentedCase();
    const service = new CaseEvidenceReportService(db);
    const target = path.join(directory, 'nachweis.pdf');

    await expect(service.exportPdf('case-1', target)).resolves.toEqual({ exported: true, filePath: target });

    expect(fs.readFileSync(target).subarray(0, 5).toString()).toBe('%PDF-');
    const [latest] = new PersonalDataAuditLogService(db).listForCase('case-1', 1);
    expect(latest).toMatchObject({ action: 'export', subjectType: 'case', purpose: 'Fallnachweis exportiert' });
    const caseRecord = (await service.build('case-1')).records.find((record) => record.kindLabel === 'Fallakte');
    expect(caseRecord?.loggedChangeCount).toBe(0);
  });

  it('führt außerhalb festgehaltene Kettenstände im Nachweis auf', async () => {
    await documentedCase();
    const anchor = await new AuditChainAnchorService(db).exportPdf(path.join(directory, 'kettenstand.pdf'));
    const head = new PersonalDataAuditLogService(db).list(2)[1];
    expect(anchor).toMatchObject({ sequence: head.sequence, entryHash: head.entryHash, exported: true });

    const report = await new CaseEvidenceReportService(db).build('case-1');

    expect(report.anchors).toEqual([{ recordedAt: expect.any(String), sequence: anchor.sequence, entryHash: anchor.entryHash }]);
  });

  it('hält keinen Kettenstand fest, solange die Kette Auffälligkeiten zeigt', async () => {
    await documentedCase();
    db.exec('DROP TRIGGER IF EXISTS personal_data_audit_no_update');
    db.prepare("UPDATE personal_data_audit_log SET purpose = 'Fallnotiz gelöscht' WHERE sequence = 2").run();
    const target = path.join(directory, 'kettenstand.pdf');

    await expect(new AuditChainAnchorService(db).exportPdf(target)).rejects.toThrow(/Auffälligkeiten/);
    expect(fs.existsSync(target)).toBe(false);
  });
});
