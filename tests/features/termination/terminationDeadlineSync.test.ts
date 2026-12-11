import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseAdapter } from '../../../services/databaseService';
import { DeadlineService } from '../../../services/deadlineService';
import { MigrationService } from '../../../services/migrationService';
import { TerminationService } from '../../../services/terminationService';
import { openTestDatabase } from '../../helpers/openTestDatabase';

let db: DatabaseAdapter;
let terminations: TerminationService;
let deadlines: DeadlineService;

beforeEach(async () => {
  db = await openTestDatabase();
  new MigrationService(db, path.resolve('database/schema.sql'), path.resolve('database/migrations')).migrate();
  const now = new Date().toISOString();
  db.prepare("INSERT INTO cases (id, case_number, display_name, category, opened_at, created_at, updated_at) VALUES ('case-1', 'SBV-2026-001', 'Kündigung', 'beratung', ?, ?, ?)").run(now, now, now);
  deadlines = new DeadlineService(db);
  terminations = new TerminationService(db, undefined, undefined, deadlines);
});

afterEach(() => db.close());

function processDeadlines(processId: string, sourceEvent?: string) {
  return deadlines.list({ processType: ['termination_hearing'] })
    .filter((deadline) => deadline.processId === processId && (!sourceEvent || deadline.sourceEvent === sourceEvent));
}

describe('Kündigungsanhörung im Fristencenter', () => {
  it('legt die SBV-Stellungnahmefrist beim Eingang automatisch an: eine Woche bei ordentlicher Kündigung', () => {
    const hearing = terminations.create({ caseId: 'case-1', terminationType: 'ordentlich', receivedAt: '2026-12-09T08:00:00.000Z' });

    expect(hearing.sbvStatementDueAt).toBe('2026-12-16T22:59:59.999Z');
    const [statement] = processDeadlines(hearing.id, 'termination.sbv_statement');
    expect(statement).toMatchObject({
      caseId: 'case-1',
      dueAt: '2026-12-16T22:59:59.999Z',
      severity: 'fatal',
      isLegalDeadline: true,
      isUserEditable: false,
      status: 'open',
    });
    expect(deadlines.listDashboard(new Date('2026-12-15T12:00:00.000Z')).some((item) => item.id === statement.id)).toBe(true);
  });

  it('verkürzt eine automatisch vorgeschlagene Frist auf drei Tage, wenn die Kündigung als außerordentlich erfasst wird', () => {
    const hearing = terminations.create({ caseId: 'case-1', receivedAt: '2026-12-09T08:00:00.000Z' });
    const updated = terminations.update(hearing.id, { terminationType: 'ausserordentlich' });

    expect(updated.sbvStatementDueAt).toBe('2026-12-12T22:59:59.999Z');
    expect(processDeadlines(hearing.id, 'termination.sbv_statement').filter((deadline) => deadline.status === 'open'))
      .toEqual([expect.objectContaining({ dueAt: '2026-12-12T22:59:59.999Z' })]);
  });

  it('behält eine bewusst gesetzte Stellungnahmefrist und überträgt sie ins Fristencenter', () => {
    const hearing = terminations.create({ caseId: 'case-1', terminationType: 'ordentlich', receivedAt: '2026-12-09T08:00:00.000Z' });
    terminations.update(hearing.id, { sbvStatementDueAt: '2026-12-21T16:00:00.000Z' });
    const updated = terminations.update(hearing.id, { terminationType: 'ausserordentlich' });

    expect(updated.sbvStatementDueAt).toBe('2026-12-21T16:00:00.000Z');
    expect(processDeadlines(hearing.id, 'termination.sbv_statement')).toEqual([
      expect.objectContaining({ dueAt: '2026-12-21T16:00:00.000Z', status: 'open' }),
    ]);
  });

  it('schließt die Stellungnahmefrist, sobald die Stellungnahme abgegeben ist', () => {
    const hearing = terminations.create({ caseId: 'case-1', terminationType: 'ordentlich', receivedAt: '2026-12-09T08:00:00.000Z' });
    terminations.update(hearing.id, { status: 'stellungnahme_abgegeben', statement: 'Stellungnahme' });

    expect(processDeadlines(hearing.id, 'termination.sbv_statement')).toEqual([
      expect.objectContaining({ status: 'done', completedNote: 'Im Vorgang erledigt' }),
    ]);
  });

  it('führt bei außerordentlicher Kündigung die Zustimmungsfiktion des Integrationsamts nach § 174 Abs. 3 SGB IX', () => {
    const hearing = terminations.create({ caseId: 'case-1', terminationType: 'ausserordentlich', protectionStatus: 'schwerbehindert', receivedAt: '2026-12-01T08:00:00.000Z' });
    terminations.update(hearing.id, { integrationOfficeRequestedAt: '2026-12-02T09:00:00.000Z' });

    expect(processDeadlines(hearing.id, 'termination.integration_office_consent_fiction')).toEqual([
      expect.objectContaining({ dueAt: '2026-12-16T22:59:59.999Z', legalBasis: '§ 174 Abs. 3 SGB IX', status: 'open' }),
    ]);

    terminations.update(hearing.id, { integrationOfficeDecisionAt: '2026-12-10T09:00:00.000Z' });
    expect(processDeadlines(hearing.id, 'termination.integration_office_consent_fiction')).toEqual([
      expect.objectContaining({ status: 'done' }),
    ]);
  });

  it('führt nach Zustimmung zur ordentlichen Kündigung die Monatsfrist nach § 171 Abs. 3 SGB IX', () => {
    const hearing = terminations.create({ caseId: 'case-1', terminationType: 'ordentlich', protectionStatus: 'gleichgestellt', receivedAt: '2026-12-01T08:00:00.000Z' });
    terminations.update(hearing.id, { integrationOfficeDecisionAt: '2027-01-31T10:00:00.000Z' });

    expect(processDeadlines(hearing.id, 'termination.declaration_after_consent')).toEqual([
      expect.objectContaining({ dueAt: '2027-02-28T22:59:59.999Z', status: 'open' }),
    ]);
  });

  it('legt ohne geklärten Schutzstatus keine Integrationsamtsfristen an', () => {
    const hearing = terminations.create({ caseId: 'case-1', terminationType: 'ausserordentlich', receivedAt: '2026-12-01T08:00:00.000Z', integrationOfficeRequestedAt: '2026-12-02T09:00:00.000Z' });

    expect(processDeadlines(hearing.id).map((deadline) => deadline.sourceEvent)).toEqual(['termination.sbv_statement']);
  });

  it('lässt vorgangsgeführte Fristen im Fristencenter nur abschließen, nicht inhaltlich ändern', () => {
    const hearing = terminations.create({ caseId: 'case-1', terminationType: 'ordentlich', receivedAt: '2026-12-09T08:00:00.000Z' });
    const [statement] = processDeadlines(hearing.id, 'termination.sbv_statement');

    expect(() => deadlines.update(statement.id, { dueAt: '2026-12-30T10:00:00.000Z', reason: 'verlängert' }))
      .toThrow('Diese Frist wird vom zugehörigen Vorgang geführt und kann nur dort geändert werden.');
    expect(deadlines.complete(statement.id, 'Stellungnahme per Mail abgegeben').status).toBe('done');

    terminations.update(hearing.id, { employerReason: 'Betriebsbedingt' });
    expect(processDeadlines(hearing.id, 'termination.sbv_statement')).toEqual([expect.objectContaining({ status: 'done' })]);
  });
});

describe('Bestandsabgleich der Kündigungsfristen', () => {
  it('legt für offene Altvorgänge ohne Fristencenter-Eintrag die Stellungnahmefrist an und ist wiederholbar', () => {
    const now = new Date().toISOString();
    db.prepare(`INSERT INTO termination_hearings (id, case_id, status, termination_type, protection_status, received_at, sbv_statement_due_at, created_at, updated_at)
      VALUES ('legacy-open', 'case-1', 'sbv_anhoerung_offen', 'ordentlich', 'unklar', '2026-12-01T08:00:00.000Z', '2026-12-08T22:59:59.999Z', ?, ?)`).run(now, now);
    db.prepare(`INSERT INTO termination_hearings (id, case_id, status, termination_type, protection_status, received_at, sbv_statement_due_at, created_at, updated_at)
      VALUES ('legacy-closed', 'case-1', 'abgeschlossen', 'ordentlich', 'unklar', '2026-11-01T08:00:00.000Z', '2026-11-08T22:59:59.999Z', ?, ?)`).run(now, now);

    terminations.reconcileDeadlines();
    terminations.reconcileDeadlines();

    expect(processDeadlines('legacy-open')).toEqual([
      expect.objectContaining({ sourceEvent: 'termination.sbv_statement', dueAt: '2026-12-08T22:59:59.999Z', status: 'open' }),
    ]);
    expect(processDeadlines('legacy-closed')).toEqual([]);
    expect(terminations.getById('legacy-open')?.sbvStatementDueAt).toBe('2026-12-08T22:59:59.999Z');
  });
});
