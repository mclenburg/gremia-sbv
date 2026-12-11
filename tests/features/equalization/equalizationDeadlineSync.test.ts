import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseAdapter } from '../../../services/databaseService';
import { DeadlineService } from '../../../services/deadlineService';
import { EqualizationService } from '../../../services/equalizationService';
import { MigrationService } from '../../../services/migrationService';
import { openTestDatabase } from '../../helpers/openTestDatabase';

let db: DatabaseAdapter;
let equalization: EqualizationService;
let deadlines: DeadlineService;

beforeEach(async () => {
  db = await openTestDatabase();
  new MigrationService(db, path.resolve('database/schema.sql'), path.resolve('database/migrations')).migrate();
  const now = new Date().toISOString();
  db.prepare("INSERT INTO cases (id, case_number, display_name, category, opened_at, created_at, updated_at) VALUES ('case-1', 'SBV-2026-002', 'Gleichstellung', 'gleichstellung', ?, ?, ?)").run(now, now, now);
  deadlines = new DeadlineService(db);
  equalization = new EqualizationService(db, undefined, undefined, deadlines);
});

afterEach(() => db.close());

function objectionDeadlines(processId: string) {
  return deadlines.list({ processType: ['equalization'] }).filter((deadline) => deadline.processId === processId && deadline.sourceEvent === 'equalization.objection');
}

describe('Widerspruchsfrist im Gleichstellungsverfahren', () => {
  it('berechnet nach Ablehnung einen Monat ab Bescheidzugang statt 30 Tagen und führt die Frist im Fristencenter', () => {
    const process = equalization.create({ caseId: 'case-1', applicationStatus: 'eingereicht' });
    const rejected = equalization.update(process.id, { applicationStatus: 'abgelehnt', decisionReceivedAt: '2027-02-01T09:00:00.000Z' });

    expect(rejected.objectionDueAt).toBe('2027-03-01T22:59:59.999Z');
    expect(objectionDeadlines(process.id)).toEqual([
      expect.objectContaining({ dueAt: '2027-03-01T22:59:59.999Z', severity: 'critical', isLegalDeadline: true, status: 'open' }),
    ]);
  });

  it('verschiebt ein Fristende am Wochenende auf den nächsten Werktag (§ 64 Abs. 3 SGG)', () => {
    const process = equalization.create({ caseId: 'case-1', applicationStatus: 'abgelehnt', decisionReceivedAt: '2026-11-12T09:00:00.000Z' });
    expect(process.objectionDueAt).toBe('2026-12-14T22:59:59.999Z');
  });

  it('übernimmt eine abweichend eingetragene Frist und schließt sie, sobald Widerspruch eingelegt ist', () => {
    const process = equalization.create({ caseId: 'case-1', applicationStatus: 'abgelehnt', decisionReceivedAt: '2027-02-01T09:00:00.000Z', objectionDueAt: '2027-03-05T12:00:00.000Z' });
    expect(objectionDeadlines(process.id)).toEqual([expect.objectContaining({ dueAt: '2027-03-05T12:00:00.000Z', status: 'open' })]);

    equalization.update(process.id, { applicationStatus: 'widerspruch' });
    expect(objectionDeadlines(process.id)).toEqual([expect.objectContaining({ status: 'done' })]);
  });

  it('legt ohne Ablehnung keine Widerspruchsfrist an', () => {
    const process = equalization.create({ caseId: 'case-1', applicationStatus: 'bewilligt', decisionReceivedAt: '2027-02-01T09:00:00.000Z' });
    expect(process.objectionDueAt).toBeUndefined();
    expect(objectionDeadlines(process.id)).toEqual([]);
  });
});
