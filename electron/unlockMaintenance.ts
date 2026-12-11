import type { ApplicationServices } from './applicationServices.js';
import { reconcileProcessDeadlines } from './processDeadlineReconciliation.js';

type MaintenanceServices = Pick<ApplicationServices,
  'termination' | 'equalization' | 'prevention' | 'bem' | 'participation' | 'workplaceAccommodation'
  | 'personStatusExpiry' | 'employerObligations'>;

/**
 * Zeitabhängige Pflege nach jedem Entsperren. Durch die automatische Sperre bei
 * Inaktivität läuft sie praktisch einmal je Arbeitssitzung. Alle Schritte sind
 * idempotent; ein Fehler in einem Schritt verhindert weder das Entsperren noch die übrigen Schritte.
 */
export function runUnlockMaintenance(services: MaintenanceServices, now = new Date(), log: Pick<Console, 'warn'> = console): void {
  reconcileProcessDeadlines(services, log);
  const steps: Array<[string, () => void]> = [
    // Befristeter Schwerbehinderten- oder Gleichstellungsstatus: Vorwarnfrist und Datenschutzprüfung nach Ablauf.
    ['personStatusExpiry', () => { services.personStatusExpiry().evaluate(now); }],
    // Jahresprüfung der Arbeitgeberpflichten, u. a. Anzeige nach § 163 Abs. 2 SGB IX bis 31.03.
    ['employerObligations', () => { services.employerObligations().ensureReportingYear(now); }],
  ];
  for (const [step, run] of steps) {
    try {
      run();
    } catch (error) {
      log.warn(`Gremia.SBV unlock maintenance failed (step=${step})`, error instanceof Error ? error.name : 'UnknownError');
    }
  }
}
