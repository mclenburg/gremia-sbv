import type { ApplicationServices } from './applicationServices.js';

type ReconcilingServices = Pick<ApplicationServices, 'termination' | 'equalization' | 'prevention' | 'bem' | 'participation' | 'workplaceAccommodation'>;

/**
 * Gleicht nach dem Entsperren die von Fachvorgängen geführten Fristen mit dem Fristencenter ab
 * (Selbstheilung für Bestände, die vor der Vorgangsführung angelegt wurden). Der Abgleich ist idempotent.
 * Ein Fehler in einem Modul verhindert weder das Entsperren noch den Abgleich der übrigen Module.
 */
export function reconcileProcessDeadlines(services: ReconcilingServices, log: Pick<Console, 'warn'> = console): void {
  const steps: Array<[string, () => void]> = [
    ['termination', () => services.termination().reconcileDeadlines()],
    ['equalization', () => services.equalization().reconcileDeadlines()],
    ['prevention', () => services.prevention().reconcileDeadlines()],
    ['bem', () => services.bem().reconcileDeadlines()],
    ['participation', () => services.participation().reconcileDeadlines()],
    ['workplaceAccommodation', () => services.workplaceAccommodation().reconcileDeadlines()],
  ];
  for (const [module, run] of steps) {
    try {
      run();
    } catch (error) {
      log.warn(`Gremia.SBV process deadline reconciliation failed (module=${module})`, error instanceof Error ? error.name : 'UnknownError');
    }
  }
}
