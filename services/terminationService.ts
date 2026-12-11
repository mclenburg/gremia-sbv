import { randomUUID } from 'node:crypto';
import type { DatabaseAdapter } from './databaseService.js';
import { DatabaseUnitOfWork } from './databaseUnitOfWork.js';
import { PersonalDataAuditLogService } from './auditLogService.js';
import { MeasureLifecycleAuditService } from './measureLifecycleAuditService.js';
import { DeadlineService } from './deadlineService.js';
import { suggestedStatementDueAt, terminationProcessDeadlines } from '../src/domain/termination/terminationWorkflowPolicy.js';
import { isSameInstant } from '../src/domain/time/legalTime.js';
import type {
  CreateTerminationHearingInput,
  TerminationHearingRecord,
  TerminationHearingStatus,
  UpdateTerminationHearingInput
} from '../src/domain/models/termination.model.js';


interface TerminationHearingRow {
  id: string; case_id: string; status: TerminationHearingRecord['status']; termination_type: TerminationHearingRecord['terminationType'];
  protection_status: TerminationHearingRecord['protectionStatus']; received_at: string | null; employer_deadline_at: string | null;
  sbv_statement_due_at: string | null; works_council_hearing_at: string | null; integration_office_requested_at: string | null;
  integration_office_decision_at: string | null; integration_office_decision: string | null; employer_reason: string | null;
  missing_information: string | null; sbv_assessment: string | null; statement: string | null; created_at: string; updated_at: string;
}

function nowIso(): string {
  return new Date().toISOString();
}

function optionalIso(value?: string): string | null {
  return value ? new Date(value).toISOString() : null;
}

function mapTermination(row: TerminationHearingRow): TerminationHearingRecord {
  return {
    id: row.id,
    caseId: row.case_id,
    status: row.status,
    terminationType: row.termination_type,
    protectionStatus: row.protection_status,
    receivedAt: row.received_at ?? undefined,
    employerDeadlineAt: row.employer_deadline_at ?? undefined,
    sbvStatementDueAt: row.sbv_statement_due_at ?? undefined,
    worksCouncilHearingAt: row.works_council_hearing_at ?? undefined,
    integrationOfficeRequestedAt: row.integration_office_requested_at ?? undefined,
    integrationOfficeDecisionAt: row.integration_office_decision_at ?? undefined,
    integrationOfficeDecision: row.integration_office_decision ?? undefined,
    employerReason: row.employer_reason ?? undefined,
    missingInformation: row.missing_information ?? undefined,
    sbvAssessment: row.sbv_assessment ?? undefined,
    statement: row.statement ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

export class TerminationService {
  constructor(
    private readonly database: DatabaseAdapter,
    private readonly auditLog: PersonalDataAuditLogService = new PersonalDataAuditLogService(database),
    private readonly lifecycleAudit: MeasureLifecycleAuditService = new MeasureLifecycleAuditService(database, auditLog),
    private readonly deadlines: DeadlineService = new DeadlineService(database),
  ) {}

  private syncDeadlines(record: TerminationHearingRecord): void {
    this.deadlines.syncProcessDeadlines(
      { processType: 'termination_hearing', processId: record.id, caseId: record.caseId },
      terminationProcessDeadlines(record),
    );
  }

  private audit(action: Parameters<PersonalDataAuditLogService['append']>[0]['action'], subjectId: string | undefined, caseId: string | undefined, purpose: string): void {
    try {
      this.auditLog.append({ action, subjectType: 'termination_hearing', subjectId, caseId, purpose });
    } catch (error) {
      console.warn('Gremia.SBV audit log write failed', error instanceof Error ? error.name : 'UnknownError');
    }
  }

  list(caseId?: string): TerminationHearingRecord[] {
    const sql = caseId
      ? 'SELECT * FROM termination_hearings WHERE case_id = ? ORDER BY updated_at DESC'
      : 'SELECT * FROM termination_hearings ORDER BY updated_at DESC';
    this.audit('read', undefined, caseId, 'termination_hearing Liste anzeigen');
    const rows = caseId ? this.database.prepare<TerminationHearingRow>(sql).all(caseId) : this.database.prepare<TerminationHearingRow>(sql).all();
    return rows.map(mapTermination);
  }

  private load(id: string): TerminationHearingRecord {
    const row = this.database.prepare<TerminationHearingRow>('SELECT * FROM termination_hearings WHERE id = ?').get(id);
    if (!row) throw new Error(`Kündigungsanhörung nicht gefunden: ${id}`);
    return mapTermination(row);
  }

  /** Legt für offene Vorgänge aus dem Bestand die vorgangsgeführten Fristen an bzw. gleicht sie ab. */
  reconcileDeadlines(): void {
    const ids = this.database.prepare<{ id: string }>("SELECT id FROM termination_hearings WHERE status != 'abgeschlossen'").all().map((row) => row.id);
    for (const id of ids) this.syncDeadlines(this.load(id));
  }

  getById(id: string): TerminationHearingRecord | undefined {
    this.audit('read', id, undefined, 'termination_hearing Detail anzeigen');
    const row = this.database.prepare<TerminationHearingRow>('SELECT * FROM termination_hearings WHERE id = ?').get(id);
    return row ? mapTermination(row) : undefined;
  }

  create(input: CreateTerminationHearingInput): TerminationHearingRecord {
    const id = randomUUID();
    const timestamp = nowIso();
    const sbvStatementDueAt = input.sbvStatementDueAt ?? suggestedStatementDueAt(input.receivedAt, input.terminationType ?? 'sonstiges');
    new DatabaseUnitOfWork(this.database).run(() => {
      this.database.prepare(`
      INSERT INTO termination_hearings (
        id, case_id, status, termination_type, protection_status, received_at, employer_deadline_at,
        sbv_statement_due_at, works_council_hearing_at, integration_office_requested_at,
        integration_office_decision_at, integration_office_decision, employer_reason,
        missing_information, sbv_assessment, statement, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      input.caseId,
      input.status ?? 'eingang',
      input.terminationType ?? 'sonstiges',
      input.protectionStatus ?? 'unklar',
      optionalIso(input.receivedAt),
      optionalIso(input.employerDeadlineAt),
      optionalIso(sbvStatementDueAt),
      optionalIso(input.worksCouncilHearingAt),
      optionalIso(input.integrationOfficeRequestedAt),
      optionalIso(input.integrationOfficeDecisionAt),
      input.integrationOfficeDecision ?? null,
      input.employerReason ?? null,
      input.missingInformation ?? null,
      input.sbvAssessment ?? null,
      input.statement ?? null,
      timestamp,
      timestamp
    );
      this.lifecycleAudit.created('termination_hearing', id, input.caseId, input.status ?? 'eingang', 'manual');
      this.auditLog.append({ action: 'create', subjectType: 'termination_hearing', subjectId: id, caseId: input.caseId, purpose: 'termination_hearing angelegt' });
      this.syncDeadlines(this.load(id));
    });
    return this.getById(id)!;
  }

  update(id: string, input: UpdateTerminationHearingInput): TerminationHearingRecord {
    const existing = this.getById(id);
    if (!existing) throw new Error(`Termination hearing not found: ${id}`);

    const next = {
      status: input.status ?? existing.status,
      terminationType: input.terminationType ?? existing.terminationType,
      protectionStatus: input.protectionStatus ?? existing.protectionStatus,
      receivedAt: input.receivedAt !== undefined ? input.receivedAt : existing.receivedAt,
      employerDeadlineAt: input.employerDeadlineAt !== undefined ? input.employerDeadlineAt : existing.employerDeadlineAt,
      sbvStatementDueAt: input.sbvStatementDueAt !== undefined ? input.sbvStatementDueAt : existing.sbvStatementDueAt,
      worksCouncilHearingAt: input.worksCouncilHearingAt !== undefined ? input.worksCouncilHearingAt : existing.worksCouncilHearingAt,
      integrationOfficeRequestedAt: input.integrationOfficeRequestedAt !== undefined ? input.integrationOfficeRequestedAt : existing.integrationOfficeRequestedAt,
      integrationOfficeDecisionAt: input.integrationOfficeDecisionAt !== undefined ? input.integrationOfficeDecisionAt : existing.integrationOfficeDecisionAt,
      integrationOfficeDecision: input.integrationOfficeDecision !== undefined ? input.integrationOfficeDecision : existing.integrationOfficeDecision,
      employerReason: input.employerReason !== undefined ? input.employerReason : existing.employerReason,
      missingInformation: input.missingInformation !== undefined ? input.missingInformation : existing.missingInformation,
      sbvAssessment: input.sbvAssessment !== undefined ? input.sbvAssessment : existing.sbvAssessment,
      statement: input.statement !== undefined ? input.statement : existing.statement
    };

    // Eine noch automatisch vorgeschlagene Stellungnahmefrist folgt Eingang und Kündigungsart;
    // eine bewusst abweichend gesetzte Frist bleibt unverändert.
    const suggestion = suggestedStatementDueAt(next.receivedAt, next.terminationType);
    const statementDueAtIsSuggested = !existing.sbvStatementDueAt
      || isSameInstant(existing.sbvStatementDueAt, suggestedStatementDueAt(existing.receivedAt, existing.terminationType));
    if (input.sbvStatementDueAt === undefined && suggestion && statementDueAtIsSuggested) next.sbvStatementDueAt = suggestion;

    new DatabaseUnitOfWork(this.database).run(() => {
      this.database.prepare(`
      UPDATE termination_hearings
      SET status = ?, termination_type = ?, protection_status = ?, received_at = ?, employer_deadline_at = ?,
          sbv_statement_due_at = ?, works_council_hearing_at = ?, integration_office_requested_at = ?,
          integration_office_decision_at = ?, integration_office_decision = ?, employer_reason = ?,
          missing_information = ?, sbv_assessment = ?, statement = ?, updated_at = ?
      WHERE id = ?
    `).run(
      next.status,
      next.terminationType,
      next.protectionStatus,
      optionalIso(next.receivedAt),
      optionalIso(next.employerDeadlineAt),
      optionalIso(next.sbvStatementDueAt),
      optionalIso(next.worksCouncilHearingAt),
      optionalIso(next.integrationOfficeRequestedAt),
      optionalIso(next.integrationOfficeDecisionAt),
      next.integrationOfficeDecision ?? null,
      next.employerReason ?? null,
      next.missingInformation ?? null,
      next.sbvAssessment ?? null,
      next.statement ?? null,
      nowIso(),
      id
    );
      this.lifecycleAudit.statusChanged('termination_hearing', id, existing.caseId, existing.status, next.status);
      this.auditLog.append({ action: 'update', subjectType: 'termination_hearing', subjectId: id, caseId: existing.caseId, purpose: 'termination_hearing geändert' });
      this.syncDeadlines(this.load(id));
    });
    return this.load(id);
  }

  setStatus(id: string, status: TerminationHearingStatus): TerminationHearingRecord {
    return this.update(id, { status });
  }
}
