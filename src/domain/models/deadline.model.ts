export const DEADLINE_PROCESS_TYPES = [
  'case',
  'bem',
  'prevention',
  'equalization',
  'termination_hearing',
  'gdb',
  'custom',
  'sbv_control_protocol',
  'activity_journal',
  'sbv_participation_violation',
  'recruiting_participation',
  'sbv_meeting',
  'sbv_assembly',
  'employer_obligation_review',
  'inclusion_agreement',
  'election',
] as const;

export const DEADLINE_TYPES = ['legal_deadline', 'follow_up', 'appointment', 'warning', 'workflow_step'] as const;
export const DEADLINE_SEVERITIES = ['normal', 'important', 'critical', 'fatal'] as const;

export type DeadlineProcessType =
  | 'case'
  | 'bem'
  | 'prevention'
  | 'equalization'
  | 'termination_hearing'
  | 'gdb'
  | 'custom'
  | 'sbv_control_protocol'
  | 'activity_journal'
  | 'sbv_participation_violation'
  | 'recruiting_participation'
  | 'sbv_meeting'
  | 'sbv_assembly'
  | 'employer_obligation_review'
  | 'inclusion_agreement'
  | 'election';

export type DeadlineType = 'legal_deadline' | 'follow_up' | 'appointment' | 'warning' | 'workflow_step';
export type DeadlineSeverity = 'normal' | 'important' | 'critical' | 'fatal';
export type DeadlineStatus = 'open' | 'done' | 'overdue' | 'suspended' | 'cancelled';
export type DeadlineCalculationMode = 'manual' | 'template' | 'legal' | 'workflow';
export type DeadlineDashboardState = 'hidden' | 'upcoming' | 'due_soon' | 'critical' | 'overdue';

export interface DeadlineRecord {
  id: string;
  caseId?: string;
  measureId?: string;
  personId?: string;
  processId?: string;
  processType: DeadlineProcessType;
  deadlineType: DeadlineType;
  title: string;
  confidentialTitle?: string;
  description?: string;
  dueAt: string;
  reminderAt?: string;
  legalBasis?: string;
  sourceEvent?: string;
  severity: DeadlineSeverity;
  status: DeadlineStatus;
  calculationMode: DeadlineCalculationMode;
  isLegalDeadline: boolean;
  isUserEditable: boolean;
  warningThresholdHours: number;
  criticalThresholdHours: number;
  dashboardFromAt?: string;
  completedAt?: string;
  completedNote?: string;
  cancelledAt?: string;
  cancelledReason?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DeadlineTemplateRecord {
  id: string;
  templateKey: string;
  title: string;
  confidentialTitle?: string;
  description?: string;
  processType: DeadlineProcessType;
  deadlineType: DeadlineType;
  offsetDays: number;
  offsetHours: number;
  reminderDaysBefore?: number;
  legalBasis?: string;
  severity: DeadlineSeverity;
  isLegalDeadline: boolean;
  warningThresholdHours: number;
  criticalThresholdHours: number;
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CreateDeadlineInput {
  caseId?: string;
  measureId?: string;
  personId?: string;
  processId?: string;
  processType: DeadlineProcessType;
  deadlineType?: DeadlineType;
  title: string;
  confidentialTitle?: string;
  description?: string;
  dueAt: string;
  reminderAt?: string;
  legalBasis?: string;
  sourceEvent?: string;
  severity?: DeadlineSeverity;
  calculationMode?: DeadlineCalculationMode;
  isLegalDeadline?: boolean;
  isUserEditable?: boolean;
  warningThresholdHours?: number;
  criticalThresholdHours?: number;
}

export interface UpdateDeadlineInput {
  title?: string;
  confidentialTitle?: string;
  description?: string;
  dueAt?: string;
  reminderAt?: string;
  legalBasis?: string;
  sourceEvent?: string;
  severity?: DeadlineSeverity;
  status?: DeadlineStatus;
  completedNote?: string;
  cancelledReason?: string;
  warningThresholdHours?: number;
  criticalThresholdHours?: number;
  reason?: string;
}

export interface DeadlineAuditRecord {
  id: string;
  deadlineId: string;
  action: string;
  oldValue?: string;
  newValue?: string;
  reason?: string;
  createdAt: string;
}

export interface DeadlineDashboardItem extends DeadlineRecord {
  dashboardState: DeadlineDashboardState;
  hoursRemaining: number;
  safeTitle: string;
  actionHint: string;
}

export interface DeadlineListFilters {
  status?: DeadlineStatus[];
  processType?: DeadlineProcessType[];
  caseId?: string;
  measureId?: string;
  from?: string;
  to?: string;
  dashboardOnly?: boolean;
}

/**
 * Soll-Zustand einer Frist, die ein Fachvorgang (z. B. Kündigungsanhörung) im Fristencenter führt.
 * Der Vorgang bleibt führend: Änderungen am Vorgang werden in die Frist übernommen.
 */
export interface ProcessDeadlineSpec {
  /** Stabiler Schlüssel der Frist innerhalb des Vorgangs. */
  sourceEvent: string;
  /** Fälligkeit; ohne Wert ist die Frist im aktuellen Vorgangsstand nicht (mehr) einschlägig. */
  dueAt?: string;
  /** Der Vorgang hat den Fristzweck erreicht; eine offene Frist wird als erledigt geschlossen. */
  completed: boolean;
  title: string;
  confidentialTitle: string;
  description: string;
  legalBasis: string;
  severity: DeadlineSeverity;
  deadlineType: DeadlineType;
  isLegalDeadline: boolean;
  warningThresholdHours?: number;
  criticalThresholdHours?: number;
}

export interface ProcessDeadlineOwner {
  processType: DeadlineProcessType;
  processId: string;
  caseId?: string;
}

export interface CreateFromTemplateInput {
  templateKey: string;
  baseDate: string;
  caseId?: string;
  measureId?: string;
  personId?: string;
  processId?: string;
  overrideTitle?: string;
  overrideDueAt?: string;
  sourceEvent?: string;
}
