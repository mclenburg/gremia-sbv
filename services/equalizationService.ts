import { randomUUID } from 'node:crypto';
import type { DatabaseAdapter } from './databaseService.js';
import { DatabaseUnitOfWork } from './databaseUnitOfWork.js';
import { PersonalDataAuditLogService } from './auditLogService.js';
import { MeasureLifecycleAuditService } from './measureLifecycleAuditService.js';
import { DeadlineService } from './deadlineService.js';
import type { CreateEqualizationProcessInput, EqualizationProcessRecord, EqualizationStatus, UpdateEqualizationProcessInput } from '../src/domain/models/equalization.model.js';
import { equalizationProcessDeadlines, suggestedObjectionDueAt } from '../src/domain/equalization/equalizationWorkflowPolicy.js';
import { isSameInstant } from '../src/domain/time/legalTime.js';

/** SQLite row at the persistence boundary. Values remain scalar and must be
 * normalized by the service mapper before entering the domain model. */
type DatabaseScalar = string;
type DatabaseRow = Record<string, DatabaseScalar> & {
  status: EqualizationStatus;
  application_status: EqualizationStatus;
};

function nowIso(): string {
  return new Date().toISOString();
}

function optionalIso(value?: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

function mapEqualization(row: DatabaseRow): EqualizationProcessRecord {
  return {
    id: row.id,
    caseId: row.case_id,
    applicationStatus: row.application_status,
    agencyReference: row.agency_reference ?? undefined,
    applicationSubmittedAt: row.application_submitted_at ?? undefined,
    decisionReceivedAt: row.decision_received_at ?? undefined,
    objectionDueAt: row.objection_due_at ?? undefined,
    outcome: row.outcome ?? undefined,
    notes: undefined,
    legacyPlaintextNotesPresent: Boolean(row.notes && String(row.notes).trim()),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export class EqualizationService {
  constructor(
    private readonly database: DatabaseAdapter,
    private readonly auditLog: PersonalDataAuditLogService = new PersonalDataAuditLogService(database),
    private readonly lifecycleAudit: MeasureLifecycleAuditService = new MeasureLifecycleAuditService(database, auditLog),
    private readonly deadlines: DeadlineService = new DeadlineService(database),
  ) {}

  private load(id: string): EqualizationProcessRecord {
    const row = this.database.prepare<DatabaseRow>('SELECT * FROM equalization_processes WHERE id = ?').get(id);
    if (!row) throw new Error(`Gleichstellungsvorgang nicht gefunden: ${id}`);
    return mapEqualization(row);
  }

  private syncDeadlines(record: EqualizationProcessRecord): void {
    this.deadlines.syncProcessDeadlines(
      { processType: 'equalization', processId: record.id, caseId: record.caseId },
      equalizationProcessDeadlines(record),
    );
  }

  private audit(action: Parameters<PersonalDataAuditLogService['append']>[0]['action'], subjectId: string | undefined, caseId: string | undefined, purpose: string): void {
    try {
      this.auditLog.append({ action, subjectType: 'equalization_process', subjectId, caseId, purpose });
    } catch (error) {
      console.warn('Gremia.SBV audit log write failed', error instanceof Error ? error.name : 'UnknownError');
    }
  }

  list(caseId?: string): EqualizationProcessRecord[] {
    const sql = caseId
      ? 'SELECT * FROM equalization_processes WHERE case_id = ? ORDER BY updated_at DESC'
      : 'SELECT * FROM equalization_processes ORDER BY updated_at DESC';
    this.audit('read', undefined, caseId, 'equalization_process Liste anzeigen');
    const rows = caseId ? this.database.prepare<DatabaseRow>(sql).all(caseId) : this.database.prepare<DatabaseRow>(sql).all();
    return rows.map(mapEqualization);
  }

  create(input: CreateEqualizationProcessInput): EqualizationProcessRecord {
    const id = randomUUID();
    const timestamp = nowIso();
    const objectionDueAt = input.objectionDueAt ?? suggestedObjectionDueAt({ applicationStatus: input.applicationStatus ?? 'beratung', decisionReceivedAt: input.decisionReceivedAt });
    new DatabaseUnitOfWork(this.database).run(() => {
      this.database.prepare(`
      INSERT INTO equalization_processes (
        id, case_id, application_status, agency_reference, application_submitted_at,
        decision_received_at, objection_due_at, outcome, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.caseId,
      input.applicationStatus ?? 'beratung',
      input.agencyReference ?? null,
      optionalIso(input.applicationSubmittedAt),
      optionalIso(input.decisionReceivedAt),
      optionalIso(objectionDueAt),
      input.outcome ?? null,
      null,
      timestamp,
      timestamp
    );
      this.lifecycleAudit.created('equalization_gdb', id, input.caseId, input.applicationStatus ?? 'beratung', 'manual');
      this.auditLog.append({ action: 'create', subjectType: 'equalization_process', subjectId: id, caseId: input.caseId, purpose: 'equalization_process angelegt' });
      this.syncDeadlines(this.load(id));
    });
    return this.getById(id)!;
  }

  createForCase(caseId: string): EqualizationProcessRecord {
    return this.create({ caseId, applicationStatus: 'beratung' });
  }

  /** Legt für offene Vorgänge aus dem Bestand die vorgangsgeführten Fristen an bzw. gleicht sie ab. */
  reconcileDeadlines(): void {
    const ids = this.database.prepare<{ id: string }>("SELECT id FROM equalization_processes WHERE application_status != 'abgeschlossen'").all().map((row) => row.id);
    for (const id of ids) this.syncDeadlines(this.load(id));
  }

  getById(id: string): EqualizationProcessRecord | undefined {
    this.audit('read', id, undefined, 'equalization_process Detail anzeigen');
    const row = this.database.prepare<DatabaseRow>('SELECT * FROM equalization_processes WHERE id = ?').get(id);
    return row ? mapEqualization(row) : undefined;
  }

  update(id: string, input: UpdateEqualizationProcessInput): EqualizationProcessRecord {
    const existing = this.getById(id);
    if (!existing) throw new Error(`Equalization process not found: ${id}`);

    const next = {
      applicationStatus: input.applicationStatus ?? existing.applicationStatus,
      agencyReference: input.agencyReference !== undefined ? input.agencyReference : existing.agencyReference,
      applicationSubmittedAt: input.applicationSubmittedAt !== undefined ? input.applicationSubmittedAt : existing.applicationSubmittedAt,
      decisionReceivedAt: input.decisionReceivedAt !== undefined ? input.decisionReceivedAt : existing.decisionReceivedAt,
      objectionDueAt: input.objectionDueAt !== undefined ? input.objectionDueAt : existing.objectionDueAt,
      outcome: input.outcome !== undefined ? input.outcome : existing.outcome,
      notes: undefined
    };

    // Eine noch automatisch vorgeschlagene Widerspruchsfrist folgt Bescheidzugang und Status;
    // eine bewusst abweichend gesetzte Frist bleibt unverändert.
    const suggestion = suggestedObjectionDueAt(next);
    const objectionDueAtIsSuggested = !existing.objectionDueAt || isSameInstant(existing.objectionDueAt, suggestedObjectionDueAt(existing));
    if (input.objectionDueAt === undefined && suggestion && objectionDueAtIsSuggested) next.objectionDueAt = suggestion;

    new DatabaseUnitOfWork(this.database).run(() => {
      this.database.prepare(`
      UPDATE equalization_processes
      SET application_status = ?, agency_reference = ?, application_submitted_at = ?,
          decision_received_at = ?, objection_due_at = ?, outcome = ?, notes = ?, updated_at = ?
      WHERE id = ?
    `).run(
      next.applicationStatus,
      next.agencyReference ?? null,
      optionalIso(next.applicationSubmittedAt),
      optionalIso(next.decisionReceivedAt),
      optionalIso(next.objectionDueAt),
      next.outcome ?? null,
      null,
      nowIso(),
      id
    );

      this.lifecycleAudit.statusChanged('equalization_gdb', id, existing.caseId, existing.applicationStatus, next.applicationStatus);
      this.auditLog.append({ action: 'update', subjectType: 'equalization_process', subjectId: id, caseId: existing.caseId, purpose: 'equalization_process geändert' });
      this.syncDeadlines(this.load(id));
    });
    return this.load(id);
  }

  setStatus(id: string, status: EqualizationStatus): EqualizationProcessRecord {
    return this.update(id, { applicationStatus: status });
  }
}
