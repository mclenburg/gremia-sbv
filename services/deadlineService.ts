import { DatabaseUnitOfWork } from './databaseUnitOfWork.js';
import { randomUUID } from 'node:crypto';
import type { DatabaseAdapter } from './databaseService.js';
import { PersonalDataAuditLogService } from './auditLogService.js';
import type { CreateDeadlineInput, DeadlineDashboardItem, DeadlineStatus, DeadlineListFilters, DeadlineRecord, ProcessDeadlineOwner, ProcessDeadlineSpec, UpdateDeadlineInput } from '../src/domain/models/deadline.model.js';
import { DASHBOARD_HOURS_BEFORE_DUE, DeadlineRow, nowIso, subtractHours, mapDeadline, normalizeStatus, getHoursRemaining, getDashboardState, getActionHint, validateCaseBinding } from './deadlineSupport.js';
export { getHoursRemaining, getDashboardState, getActionHint } from './deadlineSupport.js';

/** Gespeicherte Statuswerte je fachlichem Status, einschließlich deutscher Altwerte (siehe normalizeStatus). */
function storedStatusValues(status: DeadlineStatus): string[] {
  const legacy: Partial<Record<DeadlineStatus, string>> = { open: 'offen', done: 'erledigt', overdue: 'ueberfaellig' };
  return legacy[status] ? [status, legacy[status]] : [status];
}

export class DeadlineService {
  constructor(private readonly database: DatabaseAdapter) {}

  private personalDataAudit(action: Parameters<PersonalDataAuditLogService['append']>[0]['action'], subjectId: string | undefined, caseId: string | undefined, purpose: string, metadata?: Record<string, unknown>): void {
    try {
      new PersonalDataAuditLogService(this.database).append({ action, subjectType: 'deadline', subjectId, caseId, purpose, metadata });
    } catch (error) {
      console.warn('Gremia.SBV audit log write failed', error instanceof Error ? error.name : 'UnknownError');
    }
  }

  create(input: CreateDeadlineInput): DeadlineRecord {
    return new DatabaseUnitOfWork(this.database).run(() => {
    validateCaseBinding(input);
    const id = randomUUID();
    const timestamp = nowIso();
    const warningThresholdHours = input.warningThresholdHours ?? DASHBOARD_HOURS_BEFORE_DUE;
    const criticalThresholdHours = input.criticalThresholdHours ?? 24;
    const dueAt = new Date(input.dueAt).toISOString();
    const dashboardFromAt = dueAt.startsWith('9999-') ? timestamp : subtractHours(dueAt, DASHBOARD_HOURS_BEFORE_DUE);

    this.database.prepare(`
      INSERT INTO deadlines (
        id, case_id, measure_id, person_id, process_id, process_type, deadline_type,
        title, confidential_title, description, due_at, reminder_at, legal_basis, source_event,
        severity, status, calculation_mode, is_legal_deadline, is_user_editable,
        warning_threshold_hours, critical_threshold_hours, dashboard_from_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.caseId ?? null,
      input.measureId ?? null,
      input.personId ?? null,
      input.processId ?? null,
      input.processType,
      input.deadlineType ?? 'follow_up',
      input.title,
      input.confidentialTitle ?? null,
      input.description ?? null,
      dueAt,
      input.reminderAt ?? null,
      input.legalBasis ?? null,
      input.sourceEvent ?? null,
      input.severity ?? 'normal',
      input.calculationMode ?? 'manual',
      input.isLegalDeadline ? 1 : 0,
      input.isUserEditable === false ? 0 : 1,
      warningThresholdHours,
      criticalThresholdHours,
      dashboardFromAt,
      timestamp,
      timestamp
    );

    this.audit(id, 'created', undefined, JSON.stringify(input), 'Frist angelegt');
    const auditPurpose = input.caseId ? 'Frist personenbezogen angelegt' : 'Fallaktenunabhängige Wiedervorlage angelegt';
    this.personalDataAudit('create', id, input.caseId, auditPurpose, { processType: input.processType, deadlineType: input.deadlineType ?? 'follow_up', measureId: input.measureId ?? null, isLegalDeadline: Boolean(input.isLegalDeadline) });
    return this.getById(id)!;
  
    });
  }

  list(filters: DeadlineListFilters = {}): DeadlineRecord[] {
    this.personalDataAudit('read', undefined, filters.caseId, 'Fristenliste anzeigen', { hasCaseFilter: Boolean(filters.caseId), dashboardOnly: Boolean(filters.dashboardOnly) });
    const conditions: string[] = [];
    const params: unknown[] = [];
    const addIn = (column: string, values: readonly string[]) => {
      conditions.push(`${column} IN (${values.map(() => '?').join(', ')})`);
      params.push(...values);
    };
    if (filters.status?.length) addIn('status', filters.status.flatMap(storedStatusValues));
    if (filters.processType?.length) addIn("COALESCE(process_type, 'case')", filters.processType);
    if (filters.caseId) { conditions.push('case_id = ?'); params.push(filters.caseId); }
    if (filters.measureId) { conditions.push('measure_id = ?'); params.push(filters.measureId); }
    if (filters.from) { conditions.push('due_at >= ?'); params.push(filters.from); }
    if (filters.to) { conditions.push('due_at <= ?'); params.push(filters.to); }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const deadlines = this.database.prepare<DeadlineRow>(`SELECT * FROM deadlines ${where} ORDER BY due_at ASC`).all(...params)
      .map((row) => ({ ...mapDeadline(row), status: normalizeStatus(row.status ?? undefined) }));
    return filters.dashboardOnly ? deadlines.filter((d) => getDashboardState(d) !== 'hidden') : deadlines;
  }

  listDashboard(referenceDate = new Date()): DeadlineDashboardItem[] {
    return this.list({ status: ['open', 'overdue'] })
      .map((deadline: DeadlineRecord) => {
        const dashboardState = getDashboardState(deadline, referenceDate);
        return {
          ...deadline,
          dashboardState,
          hoursRemaining: getHoursRemaining(deadline.dueAt, referenceDate),
          safeTitle: deadline.confidentialTitle ?? deadline.title,
          actionHint: getActionHint(deadline)
        } satisfies DeadlineDashboardItem;
      })
      .filter((item: DeadlineDashboardItem) => item.dashboardState !== 'hidden')
      .sort((a: DeadlineDashboardItem, b: DeadlineDashboardItem) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime());
  }

  getById(id: string): DeadlineRecord | undefined {
    const row = this.database.prepare<DeadlineRow>('SELECT * FROM deadlines WHERE id = ?').get(id);
    if (!row) return undefined;
    this.personalDataAudit('read', id, row.case_id ?? undefined, 'Fristendetail anzeigen');
    return { ...mapDeadline(row), status: normalizeStatus(row.status ?? undefined) };
  }

  update(id: string, input: UpdateDeadlineInput): DeadlineRecord {
    return new DatabaseUnitOfWork(this.database).run(() => {
    const before = this.getById(id);
    if (!before) throw new Error(`Frist nicht gefunden: ${id}`);
    const changesOnlyLifecycle = Object.keys(input).every((key) => ['status', 'completedNote', 'cancelledReason', 'reason'].includes(key));
    if (!before.isUserEditable && !changesOnlyLifecycle) {
      throw new Error('Diese Frist wird vom zugehörigen Vorgang geführt und kann nur dort geändert werden.');
    }
    return this.writeUpdate(before, input);
    });
  }

  private writeUpdate(before: DeadlineRecord, input: UpdateDeadlineInput): DeadlineRecord {
    const id = before.id;

    const nextDueAt = input.dueAt ? new Date(input.dueAt).toISOString() : before.dueAt;
    const nextWarning = input.warningThresholdHours ?? before.warningThresholdHours;
    const dashboardFromAt = subtractHours(nextDueAt, DASHBOARD_HOURS_BEFORE_DUE);
    const nextStatus = input.status ?? before.status;
    const completedAt = nextStatus === 'done' && !before.completedAt ? nowIso() : before.completedAt;
    const cancelledAt = nextStatus === 'cancelled' && !before.cancelledAt ? nowIso() : before.cancelledAt;

    this.database.prepare(`
      UPDATE deadlines SET
        title = ?, confidential_title = ?, description = ?, due_at = ?, reminder_at = ?, legal_basis = ?, source_event = ?,
        severity = ?, status = ?, completed_at = ?, completed_note = ?, cancelled_at = ?, cancelled_reason = ?,
        warning_threshold_hours = ?, critical_threshold_hours = ?, dashboard_from_at = ?, updated_at = ?
      WHERE id = ?
    `).run(
      input.title ?? before.title,
      input.confidentialTitle ?? before.confidentialTitle ?? null,
      input.description ?? before.description ?? null,
      nextDueAt,
      input.reminderAt ?? before.reminderAt ?? null,
      input.legalBasis ?? before.legalBasis ?? null,
      input.sourceEvent ?? before.sourceEvent ?? null,
      input.severity ?? before.severity,
      nextStatus,
      completedAt ?? null,
      input.completedNote ?? before.completedNote ?? null,
      cancelledAt ?? null,
      input.cancelledReason ?? before.cancelledReason ?? null,
      nextWarning,
      input.criticalThresholdHours ?? before.criticalThresholdHours,
      dashboardFromAt,
      nowIso(),
      id
    );

    this.audit(id, 'updated', JSON.stringify(before), JSON.stringify(input), input.reason ?? 'Frist geändert');
    this.personalDataAudit('update', id, before.caseId, 'Frist personenbezogen geändert', { status: nextStatus, reason: input.reason ?? null });
    return this.getById(id)!;
  }

  complete(id: string, note?: string): DeadlineRecord {
    return new DatabaseUnitOfWork(this.database).run(() => {
    return this.update(id, { status: 'done', completedNote: note, reason: note ?? 'Frist erledigt' });
  
    });
  }

  suspend(id: string, reason: string): DeadlineRecord {
    return this.update(id, { status: 'suspended', reason });
  }

  cancel(id: string, reason: string): DeadlineRecord {
    return new DatabaseUnitOfWork(this.database).run(() => {
    return this.update(id, { status: 'cancelled', cancelledReason: reason, reason });
  
    });
  }

  cancelAutomaticPersonStatusDeadlines(personId: string, expected?: { sourceEvent: 'protected_person.status_expiry_warning' | 'protected_person.status_expired_privacy_review'; dueAt?: string }): void {
    const rows = this.database.prepare<DeadlineRow>(`
      SELECT * FROM deadlines
      WHERE process_id = ?
        AND source_event IN ('protected_person.status_expiry_warning', 'protected_person.status_expired_privacy_review')
        AND status IN ('open', 'overdue')
    `).all(personId);
    for (const row of rows) {
      if (expected && row.source_event === expected.sourceEvent && (!expected.dueAt || row.due_at === expected.dueAt)) continue;
      const timestamp = nowIso();
      this.database.prepare(`
        UPDATE deadlines SET status = 'cancelled', cancelled_at = ?, cancelled_reason = ?, updated_at = ? WHERE id = ?
      `).run(timestamp, 'Statusgültigkeit der Person wurde geändert', timestamp, row.id);
      this.audit(row.id, 'updated', JSON.stringify(mapDeadline(row)), JSON.stringify({ status: 'cancelled' }), 'Statusgültigkeit der Person wurde geändert');
      this.personalDataAudit('update', row.id, row.case_id ?? undefined, 'Automatische Statusfrist nach Personenkorrektur aufgehoben', { status: 'cancelled' });
    }
  }

  cancelMissingFromEmployerListReview(personId: string): void {
    const rows = this.database.prepare<DeadlineRow>(`
      SELECT * FROM deadlines WHERE process_id = ? AND source_event = 'protected_person.missing_from_employer_list' AND status IN ('open', 'overdue')
    `).all(personId);
    for (const row of rows) {
      const timestamp = nowIso();
      this.database.prepare(`UPDATE deadlines SET status = 'cancelled', cancelled_at = ?, cancelled_reason = ?, updated_at = ? WHERE id = ?`)
        .run(timestamp, 'Person steht wieder in der Arbeitgeberliste', timestamp, row.id);
      this.audit(row.id, 'updated', JSON.stringify(mapDeadline(row)), JSON.stringify({ status: 'cancelled' }), 'Person steht wieder in der Arbeitgeberliste');
      this.personalDataAudit('update', row.id, row.case_id ?? undefined, 'Automatischen Arbeitgeberlisten-Prüfauftrag aufgehoben', { status: 'cancelled' });
    }
  }

  /**
   * Gleicht die von einem Fachvorgang geführten Fristen mit dessen aktuellem Stand ab.
   * Der Vorgang ist führend: Fälligkeiten werden nachgezogen, entfallene Fristen aufgehoben und
   * erreichte Fristzwecke als erledigt geschlossen. Bereits erledigte Fristen bleiben unangetastet.
   */
  syncProcessDeadlines(owner: ProcessDeadlineOwner, specs: ProcessDeadlineSpec[]): void {
    new DatabaseUnitOfWork(this.database).run(() => {
      for (const spec of specs) this.syncProcessDeadline(owner, spec);
    });
  }

  private syncProcessDeadline(owner: ProcessDeadlineOwner, spec: ProcessDeadlineSpec): void {
    const row = this.database.prepare<DeadlineRow>(`
      SELECT * FROM deadlines
      WHERE process_type = ? AND process_id = ? AND source_event = ? AND status != 'cancelled'
      ORDER BY created_at DESC LIMIT 1
    `).get(owner.processType, owner.processId, spec.sourceEvent);
    const current = row ? { ...mapDeadline(row), status: normalizeStatus(row.status ?? undefined) } : undefined;
    const isOpen = current?.status === 'open' || current?.status === 'overdue';

    if (!spec.dueAt) {
      if (current && isOpen) this.update(current.id, { status: 'cancelled', cancelledReason: 'Frist ist im Vorgang entfallen', reason: 'Frist ist im Vorgang entfallen' });
      return;
    }
    if (spec.completed) {
      if (current && isOpen) this.update(current.id, { status: 'done', completedNote: 'Im Vorgang erledigt', reason: 'Im Vorgang erledigt' });
      return;
    }
    if (!current) {
      this.create({
        caseId: owner.caseId,
        processId: owner.processId,
        processType: owner.processType,
        deadlineType: spec.deadlineType,
        title: spec.title,
        confidentialTitle: spec.confidentialTitle,
        description: spec.description,
        dueAt: spec.dueAt,
        legalBasis: spec.legalBasis,
        sourceEvent: spec.sourceEvent,
        severity: spec.severity,
        calculationMode: 'workflow',
        isLegalDeadline: spec.isLegalDeadline,
        isUserEditable: false,
        warningThresholdHours: spec.warningThresholdHours,
        criticalThresholdHours: spec.criticalThresholdHours,
      });
      return;
    }
    // Ältere, noch frei bearbeitbare Wiedervorlagen können im Fristencenter verschoben worden sein;
    // ihre Fälligkeit wird deshalb nicht überschrieben.
    const dueAt = new Date(spec.dueAt).toISOString();
    if (isOpen && !current.isUserEditable && current.dueAt !== dueAt) this.writeUpdate(current, { dueAt, reason: 'Fälligkeit im Vorgang geändert' });
  }

  private audit(deadlineId: string, action: string, oldValue?: string, newValue?: string, reason?: string): void {
    this.database.prepare(`
      INSERT INTO deadline_audit (id, deadline_id, action, old_value, new_value, reason, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(randomUUID(), deadlineId, action, oldValue ?? null, newValue ?? null, reason ?? null, nowIso());
  }
}
