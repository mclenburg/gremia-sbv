import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersonalDataAuditLogService } from '../../../services/auditLogService.js';
import { SecurityService } from '../../../services/securityService.js';

// Prüft das Prüfverhalten der Audit-Kette, nicht die KDF-Stärke (siehe tests/helpers/fastScrypt.ts).
vi.mock('node:crypto', async () => (await import('../../helpers/fastScrypt')).fastScryptCrypto());

const PASSWORD = 'AuditStatusPasswort!2027';
const cleanups: Array<() => void> = [];

afterEach(() => {
  vi.restoreAllMocks();
  while (cleanups.length) cleanups.pop()?.();
});

async function reopenedVault(): Promise<SecurityService> {
  const root = mkdtempSync(path.join(tmpdir(), 'gsbv-audit-session-'));
  const service = new SecurityService(root);
  cleanups.push(() => { service.lock(); rmSync(root, { recursive: true, force: true }); });
  expect((await service.setupInitialPassword(PASSWORD)).ok).toBe(true);
  const audit = new PersonalDataAuditLogService(service.getActiveDatabase());
  for (let index = 0; index < 5; index += 1) audit.append({ action: 'create', subjectType: 'case', purpose: 'SBV-Datenschutzereignis' });
  service.lock();
  expect((await service.unlock(PASSWORD)).ok).toBe(true);
  return service;
}

describe('Status der Audit-Kette in der laufenden Sitzung', () => {
  it('meldet die laufende Hintergrundprüfung ehrlich, statt die Kette ein zweites Mal vollständig zu lesen', async () => {
    const service = await reopenedVault();
    const fullScan = vi.spyOn(PersonalDataAuditLogService.prototype, 'verifyChain');

    expect(service.sessionAuditChainStatus()).toMatchObject({ ok: true, checked: 0, verification: 'running', issues: [] });
    expect(fullScan).not.toHaveBeenCalled();
  });

  it('prüft nach der Hintergrundprüfung nur noch neu hinzugekommene Einträge und zählt die ganze Kette', async () => {
    const service = await reopenedVault();
    await vi.waitFor(() => expect(service.status().auditIntegrityState).toBe('verified'), { timeout: 10_000 });
    const before = service.sessionAuditChainStatus();
    expect(before).toMatchObject({ ok: true, verification: 'verified', firstSequence: 1 });
    expect(before.checked).toBe(before.lastSequence);

    const fullScan = vi.spyOn(PersonalDataAuditLogService.prototype, 'verifyChain');
    new PersonalDataAuditLogService(service.getActiveDatabase()).append({ action: 'create', subjectType: 'case', purpose: 'SBV-Datenschutzereignis' });
    const after = service.sessionAuditChainStatus();

    expect(after).toMatchObject({ ok: true, verification: 'verified', checked: before.checked + 1 });
    expect(fullScan).not.toHaveBeenCalled();
  });

  it('sperrt den Tresor, wenn ein neuer Eintrag nachträglich verändert wurde', async () => {
    const service = await reopenedVault();
    await vi.waitFor(() => expect(service.status().auditIntegrityState).toBe('verified'), { timeout: 10_000 });
    const db = service.getActiveDatabase();
    const added = new PersonalDataAuditLogService(db).append({ action: 'create', subjectType: 'case', purpose: 'SBV-Datenschutzereignis' });
    db.exec('DROP TRIGGER personal_data_audit_no_update');
    db.prepare("UPDATE personal_data_audit_log SET purpose = 'Fallnotiz gelöscht' WHERE sequence = ?").run(added.sequence);

    expect(service.sessionAuditChainStatus()).toMatchObject({ ok: false });
    expect(service.status()).toMatchObject({ unlocked: false, auditIntegrityState: 'failed' });
  });
});
