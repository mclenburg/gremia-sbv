import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BemService } from '../../../services/bemService';
import type { DatabaseAdapter } from '../../../services/databaseService';
import { DeadlineService } from '../../../services/deadlineService';
import { MigrationService } from '../../../services/migrationService';
import { ParticipationService } from '../../../services/participationService';
import { WorkplaceAccommodationService } from '../../../services/workplaceAccommodationService';
import { openTestDatabase } from '../../helpers/openTestDatabase';

let db: DatabaseAdapter;
let deadlines: DeadlineService;

beforeEach(async () => {
  db = await openTestDatabase();
  new MigrationService(db, path.resolve('database/schema.sql'), path.resolve('database/migrations')).migrate();
  const now = new Date().toISOString();
  db.prepare("INSERT INTO cases (id, case_number, display_name, category, opened_at, created_at, updated_at) VALUES ('case-1', 'SBV-2026-010', 'Maßnahmen', 'sonstiges', ?, ?, ?)").run(now, now, now);
  deadlines = new DeadlineService(db);
});

afterEach(() => db.close());

function deadlinesOf(processId: string) {
  return deadlines.list({}).filter((deadline) => deadline.processId === processId)
    .map(({ sourceEvent, dueAt, status, isUserEditable }) => ({ sourceEvent, dueAt, status, isUserEditable }));
}

describe('Vorgangsgeführte Fristen im BEM', () => {
  it('führt Reaktionsfrist und Wiedervorlage aus dem Verfahren und schließt die Reaktionsfrist mit der Rückmeldung', () => {
    const bem = new BemService(db, undefined, undefined, deadlines);
    const process = bem.create({ caseId: 'case-1', title: 'BEM', responseDueAt: '2026-12-15T10:00:00.000Z', contactIds: [] });
    expect(deadlinesOf(process.id)).toEqual([
      { sourceEvent: 'bem_process_created', dueAt: '2026-12-15T10:00:00.000Z', status: 'open', isUserEditable: false },
    ]);

    bem.update(process.id, { responseDueAt: '2026-12-18T10:00:00.000Z', nextReviewAt: '2027-02-01T09:00:00.000Z' });
    expect(deadlinesOf(process.id)).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceEvent: 'bem_process_created', dueAt: '2026-12-18T10:00:00.000Z', status: 'open' }),
      expect.objectContaining({ sourceEvent: 'bem.next_review', dueAt: '2027-02-01T09:00:00.000Z', status: 'open' }),
    ]));

    bem.update(process.id, { employeeResponse: 'angenommen', employeeResponseAt: '2026-12-16T10:00:00.000Z' });
    expect(deadlinesOf(process.id)).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceEvent: 'bem_process_created', status: 'done' }),
      expect.objectContaining({ sourceEvent: 'bem.next_review', status: 'open' }),
    ]));
  });
});

describe('Vorgangsgeführte Fristen in der SBV-Beteiligung', () => {
  it('legt bei wiederholtem Speichern des Aussetzungsverlangens keine doppelte Nachholungsfrist an', () => {
    const participation = new ParticipationService(db, undefined, deadlines);
    const record = participation.create({ caseId: 'case-1', title: 'Versetzung', statementDueAt: '2026-12-15T10:00:00.000Z' });
    participation.update(record.id, { suspensionRequestedAt: '2026-12-10T09:00:00.000Z' });
    participation.update(record.id, { nextStep: 'Nachholung abwarten' });

    expect(deadlinesOf(record.id)).toEqual(expect.arrayContaining([
      { sourceEvent: 'case_measure_participation_created', dueAt: '2026-12-15T10:00:00.000Z', status: 'open', isUserEditable: false },
      { sourceEvent: 'case_measure_participation_suspension_requested', dueAt: '2026-12-17T22:59:59.999Z', status: 'open', isUserEditable: false },
    ]));
    expect(deadlinesOf(record.id)).toHaveLength(2);
  });

  it('erledigt die Stellungnahmefrist mit Abgabe der Stellungnahme', () => {
    const participation = new ParticipationService(db, undefined, deadlines);
    const record = participation.create({ caseId: 'case-1', title: 'Versetzung', statementDueAt: '2026-12-15T10:00:00.000Z' });
    participation.update(record.id, { statementSubmittedAt: '2026-12-14T10:00:00.000Z' });
    expect(deadlinesOf(record.id)).toEqual([expect.objectContaining({ sourceEvent: 'case_measure_participation_created', status: 'done' })]);
  });
});

describe('Vorgangsgeführte Fristen in der Arbeitsplatzgestaltung', () => {
  it('führt Umsetzungs- und Wirksamkeitsfrist und schließt beide mit dem Abschluss', () => {
    const accommodation = new WorkplaceAccommodationService(db, undefined, deadlines);
    const record = accommodation.create({
      caseId: 'case-1',
      title: 'Höhenverstellbarer Tisch',
      requestedAdjustment: 'Tisch',
      implementationDueAt: '2026-12-20T10:00:00.000Z',
    });
    accommodation.update(record.id, { effectivenessReviewAt: '2027-03-01T09:00:00.000Z' });
    expect(deadlinesOf(record.id)).toEqual(expect.arrayContaining([
      expect.objectContaining({ sourceEvent: 'case_measure_workplace_accommodation_created', dueAt: '2026-12-20T10:00:00.000Z', status: 'open' }),
      expect.objectContaining({ sourceEvent: 'case_measure_workplace_accommodation_effectiveness_review', dueAt: '2027-03-01T09:00:00.000Z', status: 'open' }),
    ]));

    accommodation.update(record.id, { status: 'abgeschlossen' });
    expect(deadlinesOf(record.id).map((deadline) => deadline.status)).toEqual(['done', 'done']);
  });

  it('übernimmt beim Bestandsabgleich offene Vorgänge ohne Frist, ohne bestehende Fristen zu verdoppeln', () => {
    const accommodation = new WorkplaceAccommodationService(db, undefined, deadlines);
    const record = accommodation.create({ caseId: 'case-1', title: 'Software', requestedAdjustment: 'Screenreader', implementationDueAt: '2026-12-20T10:00:00.000Z' });
    db.prepare('DELETE FROM deadlines WHERE process_id = ?').run(record.id);

    accommodation.reconcileDeadlines();
    accommodation.reconcileDeadlines();
    expect(deadlinesOf(record.id)).toEqual([expect.objectContaining({ sourceEvent: 'case_measure_workplace_accommodation_created', status: 'open' })]);
  });
});
