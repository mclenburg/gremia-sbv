import type { ProcessDeadlineSpec } from '../models/deadline.model.js';
import type { TerminationHearingRecord, TerminationHearingStatus, TerminationHearingWarning, TerminationType } from '../models/termination.model.js';
import { calculateLegalDeadline, type LegalPeriod } from '../time/legalDeadlineCalculator.js';

export const TERMINATION_STATUS_ORDER: TerminationHearingStatus[] = [
  'eingang',
  'unterlagen_pruefen',
  'sbv_anhoerung_offen',
  'integrationsamt_pruefen',
  'stellungnahme_in_arbeit',
  'stellungnahme_abgegeben',
  'abgeschlossen'
];

const PROTECTED_STATUSES = ['schwerbehindert', 'gleichgestellt', 'antrag_laeuft'] as const;
type ProtectedTerminationStatus = (typeof PROTECTED_STATUSES)[number];

function isProtectedTerminationStatus(status: TerminationHearingRecord['protectionStatus']): status is ProtectedTerminationStatus {
  return PROTECTED_STATUSES.some((protectedStatus) => protectedStatus === status);
}

export function terminationStatusLabel(status: TerminationHearingStatus): string {
  const labels: Record<TerminationHearingStatus, string> = {
    eingang: 'Eingang',
    unterlagen_pruefen: 'Unterlagen prüfen',
    sbv_anhoerung_offen: 'SBV-Anhörung offen',
    integrationsamt_pruefen: 'Integrationsamt prüfen',
    stellungnahme_in_arbeit: 'Stellungnahme in Arbeit',
    stellungnahme_abgegeben: 'Stellungnahme abgegeben',
    abgeschlossen: 'abgeschlossen'
  };
  return labels[status];
}

export function terminationStatusObjective(status: TerminationHearingStatus): string {
  const objectives: Record<TerminationHearingStatus, string> = {
    eingang: 'Eingang, Fristen und Schutzstatus sofort klären. Keine Stellungnahme ohne nachvollziehbare Unterrichtung.',
    unterlagen_pruefen: 'Vollständigkeit der Arbeitgeberunterlagen prüfen und fehlende Informationen konkret nachfordern.',
    sbv_anhoerung_offen: 'Unterrichtung und Anhörung der SBV nach § 178 Abs. 2 Satz 1 SGB IX absichern.',
    integrationsamt_pruefen: 'Erfordernis der Zustimmung des Integrationsamts nach §§ 168 ff. SGB IX prüfen und dokumentieren.',
    stellungnahme_in_arbeit: 'SBV-Stellungnahme rechtzeitig, konkret und fallbezogen vorbereiten.',
    stellungnahme_abgegeben: 'Abgabe dokumentieren und weitere Schritte nachhalten.',
    abgeschlossen: 'Vorgang mit Ergebnis, Fristenlage und Dokumentation schließen.'
  };
  return objectives[status];
}

export function isDoneTerminationStatus(status: TerminationHearingStatus): boolean {
  return status === 'abgeschlossen';
}

export function hasPotentialSpecialDismissalProtection(process: TerminationHearingRecord): boolean {
  return isProtectedTerminationStatus(process.protectionStatus);
}

export function isExtraordinaryTermination(type: TerminationType): boolean {
  return type === 'ausserordentlich' || type === 'verdachtskuendigung';
}

function isValidInstant(value: string | undefined): value is string {
  return Boolean(value && !Number.isNaN(new Date(value).getTime()));
}

function legalDueAt(event: string | undefined, period: LegalPeriod): string | undefined {
  if (!isValidInstant(event)) return undefined;
  // Fristen, deren Verschiebung nach § 193 BGB umstritten ist, werden konservativ ohne Verschiebung geführt.
  return calculateLegalDeadline({ event, period, shiftToNextWorkingDay: false }).dueAt;
}

/**
 * Anhörungsfrist der SBV: § 178 Abs. 2 SGB IX nennt keine eigene Frist; die Rechtsprechung
 * (BAG 13.12.2018 – 2 AZR 378/18) zieht § 102 Abs. 2 BetrVG heran: eine Woche bei ordentlicher,
 * drei Tage bei außerordentlicher Kündigung.
 */
export function suggestedStatementDueAt(receivedAt: string | undefined, terminationType: TerminationType): string | undefined {
  return legalDueAt(receivedAt, isExtraordinaryTermination(terminationType) ? { amount: 3, unit: 'days' } : { amount: 1, unit: 'weeks' });
}

/** § 174 Abs. 3 SGB IX: Entscheidet das Integrationsamt nicht binnen zwei Wochen ab Antragseingang, gilt die Zustimmung als erteilt. */
export function integrationOfficeConsentFictionAt(process: TerminationHearingRecord): string | undefined {
  if (!isExtraordinaryTermination(process.terminationType) || !hasPotentialSpecialDismissalProtection(process)) return undefined;
  return legalDueAt(process.integrationOfficeRequestedAt, { amount: 2, unit: 'weeks' });
}

/** § 171 Abs. 3 SGB IX: Nach Zustellung der Zustimmung kann die ordentliche Kündigung nur binnen eines Monats erklärt werden. */
export function ordinaryTerminationDeclarationDueAt(process: TerminationHearingRecord): string | undefined {
  if (isExtraordinaryTermination(process.terminationType) || !hasPotentialSpecialDismissalProtection(process)) return undefined;
  return legalDueAt(process.integrationOfficeDecisionAt, { amount: 1, unit: 'months' });
}

const STATEMENT_COMPLETED_STATUSES: TerminationHearingStatus[] = ['stellungnahme_abgegeben', 'abgeschlossen'];

/** Fristen, die eine Kündigungsanhörung im Fristencenter führt. */
export function terminationProcessDeadlines(process: TerminationHearingRecord): ProcessDeadlineSpec[] {
  const closed = process.status === 'abgeschlossen';
  return [
    {
      sourceEvent: 'termination.sbv_statement',
      dueAt: process.sbvStatementDueAt,
      completed: STATEMENT_COMPLETED_STATUSES.includes(process.status),
      title: 'SBV-Stellungnahme zur Kündigungsanhörung',
      confidentialTitle: 'Gremia.SBV: kritische Frist',
      description: 'Stellungnahme vor der Kündigungsentscheidung abgeben. Eine Kündigung ohne Beteiligung der SBV ist unwirksam.',
      legalBasis: '§ 178 Abs. 2 Satz 1 und 3 SGB IX i. V. m. § 102 Abs. 2 BetrVG analog',
      severity: 'fatal',
      deadlineType: 'legal_deadline',
      isLegalDeadline: true,
    },
    {
      sourceEvent: 'termination.integration_office_consent_fiction',
      dueAt: integrationOfficeConsentFictionAt(process),
      completed: closed || Boolean(process.integrationOfficeDecisionAt),
      title: 'Integrationsamt: Zustimmungsfiktion bei außerordentlicher Kündigung',
      confidentialTitle: 'Gremia.SBV: Integrationsamt-Frist',
      description: 'Ohne Entscheidung binnen zwei Wochen ab Antragseingang gilt die Zustimmung als erteilt. Stand beim Integrationsamt klären und Stellungnahme rechtzeitig einbringen.',
      legalBasis: '§ 174 Abs. 3 SGB IX',
      severity: 'critical',
      deadlineType: 'legal_deadline',
      isLegalDeadline: true,
    },
    {
      sourceEvent: 'termination.declaration_after_consent',
      dueAt: ordinaryTerminationDeclarationDueAt(process),
      completed: closed,
      title: 'Kündigungserklärung nach Zustimmung nachhalten',
      confidentialTitle: 'Gremia.SBV: Kündigungsvorgang nachhalten',
      description: 'Nur bei erteilter Zustimmung relevant: Die Kündigung kann nur binnen eines Monats nach Zustellung erklärt werden. Bei Ablehnung die Frist aufheben.',
      legalBasis: '§ 171 Abs. 3 SGB IX',
      severity: 'important',
      deadlineType: 'follow_up',
      isLegalDeadline: true,
    },
  ];
}

function isPast(value?: string): boolean {
  return Boolean(value && new Date(value).getTime() < Date.now());
}

function isNear(value?: string, hours = 24): boolean {
  if (!value) return false;
  const diff = new Date(value).getTime() - Date.now();
  return diff > 0 && diff <= hours * 60 * 60 * 1000;
}

export function evaluateTerminationWarnings(process: TerminationHearingRecord): TerminationHearingWarning[] {
  const warnings: TerminationHearingWarning[] = [];

  if (!process.receivedAt) {
    warnings.push({ level: 'critical', message: 'Eingangsdatum der Kündigungsanhörung fehlt.' });
  }

  if (process.protectionStatus === 'unklar' || process.protectionStatus === 'nicht_bekannt') {
    warnings.push({ level: 'critical', message: 'Schutzstatus ist nicht geklärt. Schwerbehinderung, Gleichstellung oder laufender Antrag müssen vor Bewertung geprüft werden.' });
  }

  if (!process.sbvStatementDueAt) {
    warnings.push({ level: 'critical', message: 'SBV-Stellungnahmefrist fehlt.' });
  }

  if (isPast(process.sbvStatementDueAt) && process.status !== 'stellungnahme_abgegeben' && process.status !== 'abgeschlossen') {
    warnings.push({ level: 'critical', message: 'SBV-Stellungnahmefrist ist überschritten.' });
  } else if (isNear(process.sbvStatementDueAt, 24) && process.status !== 'stellungnahme_abgegeben' && process.status !== 'abgeschlossen') {
    warnings.push({ level: 'warning', message: 'SBV-Stellungnahmefrist läuft innerhalb der nächsten 24 Stunden ab.' });
  }

  if (hasPotentialSpecialDismissalProtection(process) && !process.integrationOfficeRequestedAt && !process.integrationOfficeDecisionAt) {
    warnings.push(isExtraordinaryTermination(process.terminationType)
      ? { level: 'critical', message: 'Außerordentliche Kündigung: Der Arbeitgeber kann die Zustimmung des Integrationsamts nur binnen zwei Wochen ab Kenntnis der Kündigungsgründe beantragen (§ 174 Abs. 2 SGB IX). Antrag ist nicht dokumentiert.' }
      : { level: 'critical', message: 'Besonderer Kündigungsschutz prüfen: Zustimmung des Integrationsamts ist nicht dokumentiert (§ 168 SGB IX).' });
  }

  if (process.protectionStatus === 'antrag_laeuft') {
    warnings.push({ level: 'warning', message: 'Laufender Antrag: Sonderkündigungsschutz besteht nach § 173 Abs. 3 SGB IX in der Regel nur, wenn der Antrag mindestens drei Wochen vor Zugang der Kündigung gestellt wurde. Antragsdatum klären.' });
  }

  if (hasPotentialSpecialDismissalProtection(process)) {
    warnings.push({ level: 'info', message: 'Besteht das Arbeitsverhältnis bei Zugang der Kündigung noch nicht länger als sechs Monate, entfällt die Zustimmung des Integrationsamts (§ 173 Abs. 1 Satz 1 Nr. 1 SGB IX). Die Anhörung der SBV bleibt trotzdem Pflicht.' });
  }

  if (STATEMENT_COMPLETED_STATUSES.includes(process.status)) {
    warnings.push({ level: 'info', message: 'Beschäftigte auf die Klagefrist hinweisen: drei Wochen ab Zugang der Kündigung (§ 4 Satz 1 KSchG); ist die Zustimmung des Integrationsamts erforderlich, läuft sie erst ab Bekanntgabe der Entscheidung (§ 4 Satz 4 KSchG). Anwaltliche oder gewerkschaftliche Prüfung empfehlen.' });
  }

  if (!process.employerReason) {
    warnings.push({ level: 'warning', message: 'Kündigungsgrund / Arbeitgebervortrag fehlt.' });
  }

  if (!process.missingInformation && process.status === 'unterlagen_pruefen') {
    warnings.push({ level: 'info', message: 'Bei unvollständigen Unterlagen fehlende Informationen ausdrücklich dokumentieren.' });
  }

  if (process.status === 'stellungnahme_in_arbeit' && !process.statement) {
    warnings.push({ level: 'warning', message: 'Status steht auf Stellungnahme in Arbeit, aber der Stellungnahmetext fehlt.' });
  }

  return warnings;
}

export function suggestNextTerminationStatus(process: TerminationHearingRecord): TerminationHearingStatus | undefined {
  if (process.status === 'eingang' && process.receivedAt) return 'unterlagen_pruefen';
  if (process.status === 'unterlagen_pruefen' && process.employerReason) return 'sbv_anhoerung_offen';
  if (process.status === 'sbv_anhoerung_offen' && hasPotentialSpecialDismissalProtection(process)) return 'integrationsamt_pruefen';
  if ((process.status === 'sbv_anhoerung_offen' || process.status === 'integrationsamt_pruefen') && process.sbvAssessment) return 'stellungnahme_in_arbeit';
  if (process.status === 'stellungnahme_in_arbeit' && process.statement) return 'stellungnahme_abgegeben';
  if (process.status === 'stellungnahme_abgegeben') return 'abgeschlossen';
  return undefined;
}
