import type { CreateDeadlineInput, DeadlineDashboardState, DeadlineRecord, DeadlineStatus } from '../src/domain/models/deadline.model.js';
export const DASHBOARD_HOURS_BEFORE_DUE = 48;

export interface DeadlineRow {
  id: string; case_id: string | null; measure_id: string | null; person_id: string | null; process_id: string | null;
  process_type: DeadlineRecord['processType'] | null; deadline_type: DeadlineRecord['deadlineType'] | null; title: string;
  confidential_title: string | null; description: string | null; notes: string | null; due_at: string; reminder_at: string | null;
  legal_basis: string | null; source_event: string | null; severity: DeadlineRecord['severity'] | null; status: DeadlineStatus | null;
  calculation_mode: DeadlineRecord['calculationMode'] | null; is_legal_deadline: number; is_user_editable: number | null;
  warning_threshold_hours: number | null; critical_threshold_hours: number | null; dashboard_from_at: string | null;
  completed_at: string | null; completed_note: string | null; cancelled_at: string | null; cancelled_reason: string | null;
  created_at: string; updated_at: string;
}


export function nowIso(): string {
  return new Date().toISOString();
}

export function subtractHours(baseIso: string, hours: number): string {
  const base = new Date(baseIso);
  if (Number.isNaN(base.getTime())) throw new Error(`Invalid date: ${baseIso}`);
  base.setUTCHours(base.getUTCHours() - hours);
  return base.toISOString();
}

export function bool(value: unknown): boolean {
  return Boolean(value);
}

export function mapDeadline(row: DeadlineRow): DeadlineRecord {
  const warningThresholdHours = Number(row.warning_threshold_hours ?? DASHBOARD_HOURS_BEFORE_DUE);
  const dueAt = row.due_at;
  return {
    id: row.id,
    caseId: row.case_id ?? undefined,
    measureId: row.measure_id ?? undefined,
    personId: row.person_id ?? undefined,
    processId: row.process_id ?? undefined,
    processType: row.process_type ?? 'case',
    deadlineType: row.deadline_type ?? 'follow_up',
    title: row.title,
    confidentialTitle: row.confidential_title ?? undefined,
    description: row.description ?? row.notes ?? undefined,
    dueAt,
    reminderAt: row.reminder_at ?? undefined,
    legalBasis: row.legal_basis ?? undefined,
    sourceEvent: row.source_event ?? undefined,
    severity: row.severity ?? 'normal',
    status: row.status ?? 'open',
    calculationMode: row.calculation_mode ?? 'manual',
    isLegalDeadline: bool(row.is_legal_deadline),
    isUserEditable: row.is_user_editable === undefined ? true : bool(row.is_user_editable),
    warningThresholdHours,
    criticalThresholdHours: Number(row.critical_threshold_hours ?? 24),
    dashboardFromAt: row.dashboard_from_at ?? subtractHours(dueAt, warningThresholdHours),
    completedAt: row.completed_at ?? undefined,
    completedNote: row.completed_note ?? undefined,
    cancelledAt: row.cancelled_at ?? undefined,
    cancelledReason: row.cancelled_reason ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export function normalizeStatus(status: string | undefined): DeadlineStatus {
  if (status === 'erledigt') return 'done';
  if (status === 'ueberfaellig') return 'overdue';
  if (status === 'offen') return 'open';
  return (status ?? 'open') as DeadlineStatus;
}

export function getHoursRemaining(dueAt: string, referenceDate = new Date()): number {
  return (new Date(dueAt).getTime() - referenceDate.getTime()) / (1000 * 60 * 60);
}

export function getDashboardState(deadline: DeadlineRecord, referenceDate = new Date()): DeadlineDashboardState {
  const status = normalizeStatus(deadline.status);
  if (status === 'done' || status === 'cancelled' || status === 'suspended') return 'hidden';

  const hoursRemaining = getHoursRemaining(deadline.dueAt, referenceDate);
  if (hoursRemaining < 0 || status === 'overdue') return 'overdue';
  if (hoursRemaining <= deadline.criticalThresholdHours) return 'critical';

  // Harte Produktregel: Das Dashboard zeigt nur Fristen, die überschritten sind
  // oder innerhalb der nächsten 48 Stunden fällig werden. Frühere Wiedervorlagen
  // bleiben in der Fristenliste, aber nicht auf der Arbeitsübersicht.
  if (hoursRemaining <= DASHBOARD_HOURS_BEFORE_DUE) return 'due_soon';

  return 'hidden';
}

export function getActionHint(deadline: DeadlineRecord): string {
  if (deadline.processType === 'termination_hearing') return 'Kündigungsvorgang sofort prüfen: Unterlagen, Integrationsamt, SBV-Stellungnahme.';
  if (deadline.processType === 'bem') return 'BEM-Schritt prüfen: Freiwilligkeit, Datenschutz, nächste Maßnahme dokumentieren.';
  if (deadline.processType === 'prevention') return 'Präventionsverfahren prüfen: Arbeitgeberreaktion und Einschaltung Inklusionsamt nachhalten.';
  if (deadline.processType === 'equalization') return 'Gleichstellungsverfahren prüfen: Nachweise, Sachstand und ggf. Widerspruchsfrist klären.';
  if (deadline.processType === 'gdb') return 'Bescheid/Zugang/Rechtsbehelfsbelehrung prüfen; ggf. Beratung oder Rechtsvertretung empfehlen.';
  if (deadline.processType === 'sbv_control_protocol') return 'Übergreifendes Steuerungsprotokoll prüfen: Arbeitgeber-/BR-Rückmeldung, Ergebnis und nächsten Schritt dokumentieren.';
  if (deadline.processType === 'activity_journal') return 'Journal-Wiedervorlage prüfen: Ergebnis, Nachfassung oder Abschluss bewusst dokumentieren.';
  if (deadline.processType === 'sbv_participation_violation') return 'Beteiligungsverstoß prüfen: Nachholung, Reaktion oder Eskalation bewusst dokumentieren.';
  if (deadline.processType === 'recruiting_participation') return 'Stellenbesetzung prüfen: Unterlagen, Gesprächsnachhaltung oder Anhörung vor Auswahlentscheidung kontrollieren.';
  if (deadline.processType === 'election') return 'Wahlvorbereitung prüfen: Wahlorgan, Unterlagen und nächste gesetzliche Frist nachhalten.';
  if (deadline.sourceEvent === 'protected_person.status_expiry_warning' || deadline.sourceEvent === 'protected_person.status_expired_privacy_review') {
    return 'Statusnachweis im Personenverzeichnis prüfen: Status aktualisieren, Fortspeicherung begründen oder Datenschutzprüfung starten.';
  }
  return 'Nächsten Schritt im Fall prüfen und dokumentieren.';
}


export function validateCaseBinding(input: CreateDeadlineInput): void {
  if (input.caseId !== undefined && !input.caseId.trim()) {
    throw new Error('Ein angegebener Fallbezug darf nicht leer sein.');
  }
}
