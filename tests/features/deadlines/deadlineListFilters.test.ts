import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { DatabaseAdapter } from '../../../services/databaseService';
import { DeadlineService } from '../../../services/deadlineService';
import { MigrationService } from '../../../services/migrationService';
import { openTestDatabase } from '../../helpers/openTestDatabase';

let db: DatabaseAdapter;
let deadlines: DeadlineService;

beforeEach(async () => {
  db = await openTestDatabase();
  new MigrationService(db, path.resolve('database/schema.sql'), path.resolve('database/migrations')).migrate();
  const now = new Date().toISOString();
  for (const id of ['case-1', 'case-2']) {
    db.prepare("INSERT INTO cases (id, case_number, display_name, category, opened_at, created_at, updated_at) VALUES (?, ?, 'Fall', 'beratung', ?, ?, ?)").run(id, `SBV-${id}`, now, now, now);
  }
  deadlines = new DeadlineService(db);
});

afterEach(() => db.close());

function create(title: string, overrides: Partial<Parameters<DeadlineService['create']>[0]> = {}) {
  return deadlines.create({ processType: 'case', title, dueAt: '2027-01-10T10:00:00.000Z', ...overrides });
}

describe('Fristenliste mit Filtern', () => {
  it('filtert nach Status, Vorgangsart, Fall und Zeitraum und sortiert nach Fälligkeit', () => {
    create('spät', { caseId: 'case-1', dueAt: '2027-02-01T10:00:00.000Z' });
    create('früh', { caseId: 'case-1', dueAt: '2027-01-05T10:00:00.000Z' });
    create('anderer Fall', { caseId: 'case-2' });
    create('BEM', { caseId: 'case-1', processType: 'bem' });
    const done = create('erledigt', { caseId: 'case-1' });
    deadlines.complete(done.id);

    expect(deadlines.list({ caseId: 'case-1', processType: ['case'], status: ['open', 'overdue'] }).map((d) => d.title)).toEqual(['früh', 'spät']);
    expect(deadlines.list({ from: '2027-01-06T00:00:00.000Z', to: '2027-01-31T00:00:00.000Z', status: ['open'] }).map((d) => d.title).sort()).toEqual(['BEM', 'anderer Fall']);
    expect(deadlines.list({ status: ['done'] }).map((d) => d.title)).toEqual(['erledigt']);
  });

  it('berücksichtigt Altbestände mit deutschen Statuswerten', () => {
    const legacy = create('Altfrist');
    db.prepare("UPDATE deadlines SET status = 'offen' WHERE id = ?").run(legacy.id);

    expect(deadlines.list({ status: ['open'] })).toEqual([expect.objectContaining({ id: legacy.id, status: 'open' })]);
  });
});
