import type { ProcessDeadlineSpec } from '../models/deadline.model.js';
import type { EqualizationProcessRecord, EqualizationWarning } from '../models/equalization.model.js';
import { calculateLegalDeadline } from '../time/legalDeadlineCalculator.js';

export const EQUALIZATION_STATUS_ORDER = ['beratung', 'vorbereitung', 'eingereicht', 'nachfrage', 'bewilligt', 'abgelehnt', 'widerspruch', 'abgeschlossen'] as const;

export function equalizationStatusLabel(status: string): string {
  const labels: Record<string, string> = {
    beratung: 'Beratung',
    vorbereitung: 'Antrag vorbereiten',
    eingereicht: 'Antrag eingereicht',
    nachfrage: 'Nachfrage / Unterlagen',
    bewilligt: 'bewilligt',
    abgelehnt: 'abgelehnt',
    widerspruch: 'Widerspruch',
    abgeschlossen: 'abgeschlossen'
  };
  return labels[status] ?? status;
}

export function isDoneEqualizationStatus(status: string): boolean {
  return status === 'bewilligt' || status === 'abgeschlossen';
}

export function evaluateEqualizationWarnings(process: EqualizationProcessRecord): EqualizationWarning[] {
  const warnings: EqualizationWarning[] = [];
  if ((process.applicationStatus === 'eingereicht' || process.applicationStatus === 'nachfrage') && !process.agencyReference) {
    warnings.push({ level: 'info', message: 'Aktenzeichen / Geschäftszeichen der Agentur für Arbeit fehlt.' });
  }
  if ((process.applicationStatus === 'eingereicht' || process.applicationStatus === 'nachfrage') && !process.applicationSubmittedAt) {
    warnings.push({ level: 'warning', message: 'Einreichungsdatum des Gleichstellungsantrags fehlt.' });
  }
  if ((process.applicationStatus === 'abgelehnt' || process.applicationStatus === 'widerspruch') && !process.objectionDueAt) {
    warnings.push({ level: 'critical', message: 'Ablehnung dokumentiert, aber Widerspruchsfrist fehlt.' });
  }
  if (process.applicationStatus === 'widerspruch' && !process.notes) {
    warnings.push({ level: 'warning', message: 'Widerspruch läuft: Begründung / nächste Schritte fehlen.' });
  }
  return warnings;
}

/**
 * Widerspruchsfrist gegen einen ablehnenden Bescheid: ein Monat nach Bekanntgabe (§ 84 Abs. 1 SGG),
 * Fristende an Wochenenden und Feiertagen am nächsten Werktag (§ 64 Abs. 3 SGG). Gerechnet wird ab dem
 * dokumentierten Zugang; die Bekanntgabefiktion des § 37 Abs. 2 SGB X kann das Fristende nur nach hinten verschieben.
 */
export function suggestedObjectionDueAt(process: Pick<EqualizationProcessRecord, 'applicationStatus' | 'decisionReceivedAt'>): string | undefined {
  if (process.applicationStatus !== 'abgelehnt' || !process.decisionReceivedAt) return undefined;
  if (Number.isNaN(new Date(process.decisionReceivedAt).getTime())) return undefined;
  return calculateLegalDeadline({ event: process.decisionReceivedAt, period: { amount: 1, unit: 'months' }, shiftToNextWorkingDay: true }).dueAt;
}

/** Fristen, die ein Gleichstellungs- oder GdB-Vorgang im Fristencenter führt. */
export function equalizationProcessDeadlines(process: EqualizationProcessRecord): ProcessDeadlineSpec[] {
  return [{
    sourceEvent: 'equalization.objection',
    dueAt: process.applicationStatus === 'bewilligt' ? undefined : process.objectionDueAt,
    completed: process.applicationStatus === 'widerspruch' || process.applicationStatus === 'abgeschlossen',
    title: 'Widerspruchsfrist gegen ablehnenden Bescheid',
    confidentialTitle: 'Gremia.SBV: Widerspruchsfrist prüfen',
    description: 'Frist aus Bescheid und Rechtsbehelfsbelehrung prüfen. Die SBV unterstützt, ersetzt aber keine Rechtsvertretung.',
    legalBasis: '§ 84 Abs. 1 SGG, § 64 Abs. 3 SGG',
    severity: 'critical',
    deadlineType: 'legal_deadline',
    isLegalDeadline: true,
  }];
}
