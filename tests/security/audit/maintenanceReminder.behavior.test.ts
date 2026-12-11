import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuditChainAnchorService } from '../../../services/auditChainAnchorService';
import { PersonalDataAuditLogService } from '../../../services/auditLogService';
import { BackupService } from '../../../services/backupService';
import { CaseHandoverChecklistService } from '../../../services/caseHandoverChecklistService';
import { CaseService } from '../../../services/caseService';
import type { DatabaseAdapter } from '../../../services/databaseService';
import { MaintenanceReminderService } from '../../../services/maintenanceReminderService';
import { MigrationService } from '../../../services/migrationService';
import { openTestDatabase } from '../../helpers/openTestDatabase';

// Prüft das Protokollieren der Sicherung, nicht die KDF-Stärke (siehe tests/helpers/fastScrypt.ts).
vi.mock('node:crypto', async () => (await import('../../helpers/fastScrypt')).fastScryptCrypto());

let db: DatabaseAdapter;
let directory: string;

function at(iso: string): Date {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) });
  return new Date(iso);
}

beforeEach(async () => {
  at('2027-01-01T08:00:00.000Z');
  db = await openTestDatabase();
  new MigrationService(db, path.resolve('database/schema.sql'), path.resolve('database/migrations')).migrate();
  db.prepare(`INSERT INTO cases (id, case_number, display_name, category, opened_at, created_at, updated_at)
    VALUES ('case-1', 'SBV-2027-001', 'Erinnerung', 'sonstiges', ?, ?, ?)`).run('2027-01-01T08:00:00.000Z', '2027-01-01T08:00:00.000Z', '2027-01-01T08:00:00.000Z');
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'gremia-reminder-'));
});

afterEach(() => {
  vi.useRealTimers();
  db.close();
  fs.rmSync(directory, { recursive: true, force: true });
});

async function createBackup(): Promise<string[]> {
  const dataDir = path.join(directory, 'vault');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(path.join(dataDir, 'gremia-sbv.vault.sqlite'), 'vault');
  const security = { getDataDirectory: () => dataDir, getActiveDatabase: () => db, checkpointAuditIntegrityForBackup: () => undefined, lock: () => undefined };
  const result = await new BackupService(security as never).createBackup(path.join(directory, 'sicherung.gsbvbackup'), 'lange Sicherungs-Passphrase 2027');
  expect(result.ok).toBe(true);
  return result.warnings ?? [];
}

describe('Erinnerung an Sicherung und Kettenstand', () => {
  it('erinnert nicht, solange keine Fallinhalte geändert wurden', () => {
    const status = new MaintenanceReminderService(db).status(at('2027-06-01T08:00:00.000Z'));
    expect(status.backup).toMatchObject({ due: false, uncoveredChanges: 0 });
    expect(status.chainAnchor).toMatchObject({ due: false, uncoveredChanges: 0 });
  });

  it('erinnert an die Sicherung, wenn die älteste ungesicherte Änderung zwei Wochen alt ist, und nicht mehr nach der Sicherung', async () => {
    await new CaseService(() => db).createNote({ caseId: 'case-1', title: 'Gespräch', noteType: 'gespraech', content: 'Inhalt' });

    expect(new MaintenanceReminderService(db).status(at('2027-01-10T08:00:00.000Z')).backup.due).toBe(false);
    const due = new MaintenanceReminderService(db).status(at('2027-01-15T08:00:00.000Z'));
    expect(due.backup).toMatchObject({ due: true, lastAt: undefined });
    expect(due.backup.uncoveredChanges).toBeGreaterThan(0);
    expect(due.chainAnchor.due).toBe(false);

    expect(await createBackup()).not.toEqual(expect.arrayContaining([expect.stringMatching(/nicht im Protokoll/)]));
    const [entry] = new PersonalDataAuditLogService(db).list(1);
    expect(entry).toMatchObject({ action: 'backup', purpose: 'Verschlüsselte Sicherung erstellt' });
    expect(new MaintenanceReminderService(db).status(at('2027-03-01T08:00:00.000Z')).backup)
      .toMatchObject({ due: false, uncoveredChanges: 0, lastAt: '2027-01-15T08:00:00.000Z' });
  });

  it('erinnert nach einem Monat ohne festgehaltenen Kettenstand und nicht mehr danach', async () => {
    await new CaseService(() => db).createNote({ caseId: 'case-1', title: 'Gespräch', noteType: 'gespraech', content: 'Inhalt' });

    expect(new MaintenanceReminderService(db).status(at('2027-02-01T08:00:00.000Z')).chainAnchor.due).toBe(true);
    await new AuditChainAnchorService(db).exportPdf(path.join(directory, 'kettenstand.pdf'));

    expect(new MaintenanceReminderService(db).status(at('2027-04-01T08:00:00.000Z')).chainAnchor)
      .toMatchObject({ due: false, uncoveredChanges: 0, lastAt: '2027-02-01T08:00:00.000Z' });
  });

  it('weist in der Checkliste der Amtsübergabe auf einen nicht festgehaltenen Kettenstand hin', async () => {
    await new CaseService(() => db).createNote({ caseId: 'case-1', title: 'Gespräch', noteType: 'gespraech', content: 'Inhalt' });
    const checklist = () => new CaseHandoverChecklistService(db).build({ packageType: 'office_handover', caseIds: ['case-1'] });

    expect(checklist().items.find((entry) => entry.id === 'chain_anchor')).toMatchObject({ state: 'attention', requiresAcknowledgement: false });
    expect(checklist().readyToExport).toBe(true);

    await new AuditChainAnchorService(db).exportPdf(path.join(directory, 'kettenstand.pdf'));
    expect(checklist().items.find((entry) => entry.id === 'chain_anchor')).toMatchObject({ state: 'ready' });
    expect(new CaseHandoverChecklistService(db).build({ packageType: 'vacation_handover', caseIds: ['case-1'], expiresAt: '2027-12-31T00:00:00.000Z' })
      .items.some((entry) => entry.id === 'chain_anchor')).toBe(false);
  });
});
