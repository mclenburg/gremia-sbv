import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runUnlockMaintenance } from '../../../electron/unlockMaintenance';
import { BemService } from '../../../services/bemService';
import type { DatabaseAdapter } from '../../../services/databaseService';
import { EmployerObligationService } from '../../../services/employerObligationService';
import { EqualizationService } from '../../../services/equalizationService';
import { MigrationService } from '../../../services/migrationService';
import { ParticipationService } from '../../../services/participationService';
import { PersonStatusExpiryService } from '../../../services/personStatusExpiryService';
import { PreventionService } from '../../../services/preventionService';
import { ProtectedPersonService } from '../../../services/protectedPersonService';
import { TerminationService } from '../../../services/terminationService';
import { WorkplaceAccommodationService } from '../../../services/workplaceAccommodationService';
import { openTestDatabase } from '../../helpers/openTestDatabase';

let db: DatabaseAdapter;

beforeEach(async () => {
  db = await openTestDatabase();
  new MigrationService(db, path.resolve('database/schema.sql'), path.resolve('database/migrations')).migrate();
});

afterEach(() => {
  vi.useRealTimers();
  db.close();
});

/** Systemuhr und Prüfzeitpunkt müssen übereinstimmen, weil die Dienste mit der Systemuhr protokollieren. */
function at(iso: string): Date {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(iso) });
  return new Date(iso);
}

function services() {
  return {
    termination: () => new TerminationService(db),
    equalization: () => new EqualizationService(db),
    prevention: () => new PreventionService(db),
    bem: () => new BemService(db),
    participation: () => new ParticipationService(db),
    workplaceAccommodation: () => new WorkplaceAccommodationService(db),
    personStatusExpiry: () => new PersonStatusExpiryService(db),
    employerObligations: () => new EmployerObligationService(db),
  } as never;
}

function firstUseAt(iso: string): void {
  db.exec('DROP TRIGGER IF EXISTS personal_data_audit_no_update');
  // Alle bisherigen Einträge auf den simulierten Inbetriebnahmezeitpunkt legen (unabhängig von der Systemuhr).
  db.prepare('UPDATE personal_data_audit_log SET occurred_at = ?').run(iso);
}

function obligationYears(): number[] {
  return db.prepare<{ period_year: number }>("SELECT DISTINCT period_year FROM sbv_employer_obligation_reviews WHERE obligation_key = 'employment_report_163_2'")
    .all().map((row) => Number(row.period_year));
}

describe('Pflege nach dem Entsperren', () => {
  it('stößt die Ablaufprüfung befristeter Status an, ohne dass jemand die Personenansicht öffnet', () => {
    const now = at('2027-02-01T08:00:00.000Z');
    const person = new ProtectedPersonService(db).create({ firstName: 'Mara', lastName: 'Beispiel', protectionStatus: 'equivalent', statusValidUntil: '2027-02-20' });

    runUnlockMaintenance(services(), now);

    expect(new ProtectedPersonService(db).get(person.id)?.lifecycleState).toBe('expiring_soon');
    expect(db.prepare("SELECT status FROM deadlines WHERE process_id = ? AND source_event = 'protected_person.status_expiry_warning'").get(person.id))
      .toMatchObject({ status: 'open' });
  });

  it('legt die Jahresprüfung der Arbeitgeberanzeige für das Vorjahr einmalig an', () => {
    new ProtectedPersonService(db).create({ firstName: 'Mara', lastName: 'Beispiel', protectionStatus: 'severely_disabled' });
    firstUseAt('2026-06-01T08:00:00.000Z');
    const now = at('2027-01-10T08:00:00.000Z');

    runUnlockMaintenance(services(), now);
    runUnlockMaintenance(services(), now);

    expect(obligationYears()).toEqual([2026]);
    expect(db.prepare<{ count: number }>("SELECT COUNT(*) AS count FROM deadlines WHERE process_type = 'employer_obligation_review' AND due_at = '2027-03-31T23:59:59.000Z'").get()?.count).toBe(1);
  });

  it('erzeugt bei Inbetriebnahme nach dem Stichtag keine nachträglich überfällige Pflichtfrist', () => {
    new ProtectedPersonService(db).create({ firstName: 'Mara', lastName: 'Beispiel', protectionStatus: 'severely_disabled' });
    firstUseAt('2027-05-02T08:00:00.000Z');

    runUnlockMaintenance(services(), at('2027-05-02T09:00:00.000Z'));

    expect(obligationYears()).toEqual([]);
  });

  it('führt die übrigen Schritte aus, wenn ein Schritt scheitert, und protokolliert nur den Schritt', () => {
    const log = { warn: vi.fn() };
    const broken = { ...(services() as Record<string, unknown>), personStatusExpiry: () => ({ evaluate: () => { throw new TypeError('Mara Beispiel'); } }) };
    new ProtectedPersonService(db).create({ firstName: 'Mara', lastName: 'Beispiel', protectionStatus: 'severely_disabled' });
    firstUseAt('2026-06-01T08:00:00.000Z');

    runUnlockMaintenance(broken as never, at('2027-01-10T08:00:00.000Z'), log);

    expect(obligationYears()).toEqual([2026]);
    expect(log.warn).toHaveBeenCalledWith('Gremia.SBV unlock maintenance failed (step=personStatusExpiry)', 'TypeError');
    expect(JSON.stringify(log.warn.mock.calls)).not.toContain('Mara');
  });
});
