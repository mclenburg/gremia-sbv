import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseAdapter } from '../../../services/databaseService';
import { DeadlineService } from '../../../services/deadlineService';
import { MigrationService } from '../../../services/migrationService';
import { PreventionService } from '../../../services/preventionService';
import { openTestDatabase } from '../../helpers/openTestDatabase';

let db: DatabaseAdapter;
let prevention: PreventionService;
let deadlines: DeadlineService;

beforeEach(async () => {
  db = await openTestDatabase();
  new MigrationService(db, path.resolve('database/schema.sql'), path.resolve('database/migrations')).migrate();
  const now = new Date().toISOString();
  db.prepare("INSERT INTO cases (id, case_number, display_name, category, opened_at, created_at, updated_at) VALUES ('case-1', 'SBV-2026-003', 'Prävention', 'praevention', ?, ?, ?)").run(now, now, now);
  deadlines = new DeadlineService(db);
  prevention = new PreventionService(db, undefined, undefined, deadlines);
});

afterEach(() => db.close());

function followUps(processId: string) {
  return deadlines.list({ processType: ['prevention'] }).filter((deadline) => deadline.processId === processId);
}

describe('Wiedervorlage im Präventionsverfahren', () => {
  it('legt die Wiedervorlage an, zieht sie bei geänderter Wiedervorlage nach und schließt sie mit der Arbeitgeberreaktion', () => {
    const process = prevention.create({ caseId: 'case-1', hazardDescription: 'Gefährdung', riskType: 'kuendigung', employerResponseDueAt: '2026-12-15T10:00:00.000Z' });
    expect(followUps(process.id)).toEqual([
      expect.objectContaining({ dueAt: '2026-12-16T10:00:00.000Z', severity: 'critical', status: 'open' }),
    ]);

    prevention.update(process.id, { nextReviewAt: '2026-12-20T10:00:00.000Z' });
    expect(followUps(process.id)).toEqual([expect.objectContaining({ dueAt: '2026-12-20T10:00:00.000Z', status: 'open' })]);

    prevention.update(process.id, { employerRespondedAt: '2026-12-18T10:00:00.000Z' });
    expect(followUps(process.id)).toEqual([expect.objectContaining({ status: 'done' })]);
  });

  it('legt ohne Frist für die Arbeitgeberreaktion keine Wiedervorlage an', () => {
    const process = prevention.create({ caseId: 'case-1', hazardDescription: 'Gefährdung' });
    expect(followUps(process.id)).toEqual([]);
  });
});
