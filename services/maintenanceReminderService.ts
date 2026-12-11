import type { DatabaseAdapter } from './databaseService.js';
import { AUDIT_CHAIN_ANCHOR_SUBJECT_TYPE } from './auditChainAnchorService.js';
import type { MaintenanceReminder, MaintenanceReminders } from '../src/domain/models/compliance.model.js';

/** Fachliche Änderungen, die durch Sicherung bzw. festgehaltenen Kettenstand abgedeckt sein sollen. */
const CONTENT_WRITE_ACTIONS = ['create', 'update', 'delete', 'import', 'anonymize', 'restore'] as const;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Spätestens nach dieser Zeit sollen Änderungen in einer Sicherung stecken. */
export const BACKUP_REMINDER_DAYS = 14;
/** Spätestens nach dieser Zeit sollen Änderungen durch einen festgehaltenen Kettenstand abgedeckt sein. */
export const CHAIN_ANCHOR_REMINDER_DAYS = 30;

/**
 * Erinnert an Sicherung und Kettenstand, sobald die älteste noch nicht abgedeckte
 * Änderung zu lange zurückliegt. Ohne Änderungen gibt es keine Erinnerung.
 */
export class MaintenanceReminderService {
  constructor(private readonly database: DatabaseAdapter) {}

  status(now = new Date()): MaintenanceReminders {
    return {
      backup: this.reminder("action = 'backup'", BACKUP_REMINDER_DAYS, now),
      chainAnchor: this.reminder('subject_type = ?', CHAIN_ANCHOR_REMINDER_DAYS, now, AUDIT_CHAIN_ANCHOR_SUBJECT_TYPE),
    };
  }

  private reminder(coverageCondition: string, days: number, now: Date, ...params: unknown[]): MaintenanceReminder {
    const last = this.database.prepare<{ sequence: number; occurred_at: string }>(
      `SELECT sequence, occurred_at FROM personal_data_audit_log WHERE ${coverageCondition} ORDER BY sequence DESC LIMIT 1`,
    ).get(...params);
    const oldestUncovered = this.database.prepare<{ value: string | null; count: number }>(`
      SELECT MIN(occurred_at) AS value, COUNT(*) AS count FROM personal_data_audit_log
      WHERE sequence > ? AND action IN (${CONTENT_WRITE_ACTIONS.map(() => '?').join(', ')})
    `).get(Number(last?.sequence ?? 0), ...CONTENT_WRITE_ACTIONS);
    const uncoveredChanges = Number(oldestUncovered?.count ?? 0);
    const oldest = oldestUncovered?.value ? new Date(oldestUncovered.value).getTime() : undefined;
    return {
      lastAt: last?.occurred_at,
      uncoveredChanges,
      due: uncoveredChanges > 0 && oldest !== undefined && now.getTime() - oldest >= days * DAY_MS,
    };
  }
}
