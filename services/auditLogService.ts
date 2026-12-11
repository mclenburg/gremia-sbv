import { createHmac, hkdfSync, randomUUID, timingSafeEqual } from 'node:crypto';
import type { DatabaseAdapter } from './databaseService.js';
import type {
  CreatePersonalDataAuditInput,
  PersonalDataAuditChainStatus,
  PersonalDataAuditRecord
} from '../src/domain/models/audit.model.js';
import {
  AuditHashChainVerifier,
  computeAuditEntryHash,
  normalizeAuditMetadata,
  sanitizeAuditActor,
  sanitizeAuditPurpose,
  PERSONAL_DATA_AUDIT_GENESIS_HASH,
  verifyAuditHashChain,
  type AuditChainIssue,
  type AuditChainRowInput
} from './auditHashChain.js';
import {
  AUDIT_CONTENT_FINGERPRINT_FIELD,
  AUDIT_CONTENT_WRITE_ACTIONS,
  computeContentFingerprint
} from './auditContentFingerprint.js';
import { ensurePersonalDataAuditRuntimeSchema } from './runtimeSchemaCompatibility.js';

/** SQLite row at the persistence boundary. Values remain scalar and must be
 * normalized by the service mapper before entering the domain model. */
type DatabaseScalar = string;
type DatabaseRow = Record<string, DatabaseScalar> & { action: PersonalDataAuditRecord['action']; };

interface AuditIntegrityContext { key: Buffer; legacyMaxSequence: number; anchorSequence?: number; anchorHash?: string; highestSequenceSeen: number }
const auditIntegrityKeys = new WeakMap<DatabaseAdapter, AuditIntegrityContext>();

export function registerAuditIntegrityKey(database: DatabaseAdapter, databaseKey: Buffer, legacyMaxSequence: number, anchor?: { sequence: number; entryHash: string }): void {
  if (databaseKey.length !== 32 || !Number.isSafeInteger(legacyMaxSequence) || legacyMaxSequence < 0) {
    throw new Error('Ungültige Audit-Integritätskonfiguration.');
  }
  releaseAuditIntegrityKey(database);
  const key = Buffer.from(hkdfSync('sha256', databaseKey, Buffer.alloc(0), 'gremia-sbv-audit-entry-mac-v1', 32));
  const highestSequenceSeen = Number(database.prepare<{ sequence: number }>(
    'SELECT sequence FROM personal_data_audit_log ORDER BY sequence DESC LIMIT 1'
  ).get()?.sequence ?? 0);
  auditIntegrityKeys.set(database, { key, legacyMaxSequence, anchorSequence: anchor?.sequence, anchorHash: anchor?.entryHash, highestSequenceSeen });
}

export function setAuditIntegrityCheckpoint(database: DatabaseAdapter, sequence: number, entryHash: string): void {
  const context = auditIntegrityKeys.get(database);
  if (!context) throw new Error('Audit-Integritätsschlüssel fehlt.');
  context.anchorSequence = sequence;
  context.anchorHash = entryHash;
}

export function releaseAuditIntegrityKey(database: DatabaseAdapter): void {
  const context = auditIntegrityKeys.get(database);
  context?.key.fill(0);
  auditIntegrityKeys.delete(database);
}

function auditEntryMac(key: Buffer, id: string, sequence: number, entryHash: string): string {
  return createHmac('sha256', key).update(`${id}:${sequence}:${entryHash}`, 'utf8').digest('hex');
}

function nowIso(): string {
  return new Date().toISOString();
}

export function ensurePersonalDataAuditSchema(db: DatabaseAdapter): void {
  ensurePersonalDataAuditRuntimeSchema(db);
}

function mapAudit(row: DatabaseRow): PersonalDataAuditRecord {
  return {
    id: row.id,
    sequence: Number(row.sequence),
    occurredAt: row.occurred_at,
    actor: row.actor,
    action: row.action,
    subjectType: row.subject_type,
    subjectId: row.subject_id ?? undefined,
    caseId: row.case_id ?? undefined,
    purpose: row.purpose,
    metadataJson: row.metadata_json,
    previousHash: row.previous_hash,
    entryHash: row.entry_hash
  };
}

function mapChainRow(row: DatabaseRow): AuditChainRowInput {
  return {
    id: row.id,
    sequence: Number(row.sequence),
    occurredAt: row.occurred_at,
    actor: row.actor,
    action: row.action,
    subjectType: row.subject_type,
    subjectId: row.subject_id ?? null,
    caseId: row.case_id ?? null,
    purpose: row.purpose,
    metadataJson: row.metadata_json,
    previousHash: row.previous_hash,
    entryHash: row.entry_hash,
    entryMac: row.entry_mac ?? null
  };
}

export class PersonalDataAuditLogService {
  constructor(private readonly database: DatabaseAdapter, private readonly actor = 'local-sbv-user') {}

  append(input: CreatePersonalDataAuditInput): PersonalDataAuditRecord {
    const previous = this.database.prepare<DatabaseRow>('SELECT sequence, entry_hash FROM personal_data_audit_log ORDER BY sequence DESC LIMIT 1').get();
    const sequence = Number(previous?.sequence ?? 0) + 1;
    const context = auditIntegrityKeys.get(this.database);
    if (context && sequence <= context.highestSequenceSeen) {
      throw new Error('Audit-Kette wurde während der Sitzung gekürzt. Neuer Eintrag verweigert.');
    }
    const previousHash = previous?.entry_hash ?? PERSONAL_DATA_AUDIT_GENESIS_HASH;
    const occurredAt = nowIso();
    const metadataJson = normalizeAuditMetadata(this.withContentFingerprint(input), input.subjectType);
    const id = randomUUID();
    const actor = sanitizeAuditActor(input.actor ?? this.actor);
    const purpose = sanitizeAuditPurpose(input.purpose);
    const entryHash = computeAuditEntryHash({
      sequence,
      occurredAt,
      actor,
      action: input.action,
      subjectType: input.subjectType,
      subjectId: input.subjectId ?? null,
      caseId: input.caseId ?? null,
      purpose,
      metadataJson,
      previousHash
    });

    const entryMac = context ? auditEntryMac(context.key, id, sequence, entryHash) : null;

    const columns = 'id, sequence, occurred_at, actor, action, subject_type, subject_id, case_id, purpose, metadata_json, previous_hash, entry_hash';
    const values = [
      id,
      sequence,
      occurredAt,
      actor,
      input.action,
      input.subjectType,
      input.subjectId ?? null,
      input.caseId ?? null,
      purpose,
      metadataJson,
      previousHash,
      entryHash
    ];
    this.database.prepare(`INSERT INTO personal_data_audit_log (${columns}${context ? ', entry_mac' : ''}) VALUES (${values.map(() => '?').join(', ')}${context ? ', ?' : ''})`)
      .run(...values, ...(context ? [entryMac] : []));
    if (context) context.highestSequenceSeen = Math.max(context.highestSequenceSeen, sequence);

    const created = this.database.prepare<DatabaseRow>('SELECT * FROM personal_data_audit_log WHERE id = ?').get(id);
    if (created) return mapAudit(created);

    // Einige schlanke Test-/Diagnose-Adapter bilden INSERTs nach, geben aber
    // keine anschließend selektierbare Zeile zurück. Für den produktiven
    // SQLCipher-/SQLite-Adapter bleibt der SELECT der maßgebliche Pfad; für
    // diese Adapter liefern wir denselben Datensatz aus den gerade berechneten
    // Werten zurück, statt beim Auditieren Fachservices mit einem TypeError zu
    // stören.
    return {
      id,
      sequence,
      occurredAt,
      actor,
      action: input.action,
      subjectType: input.subjectType,
      subjectId: input.subjectId ?? undefined,
      caseId: input.caseId ?? undefined,
      purpose,
      metadataJson,
      previousHash,
      entryHash
    };
  }

  /**
   * Der Fingerabdruck wird hier zentral aus dem gespeicherten Datensatz
   * berechnet; ein vom Aufrufer mitgegebener Wert wird nie übernommen.
   */
  private withContentFingerprint(input: CreatePersonalDataAuditInput): Record<string, unknown> | undefined {
    const { [AUDIT_CONTENT_FINGERPRINT_FIELD]: _ignored, ...metadata } = input.metadata ?? {};
    if (!input.subjectId || !AUDIT_CONTENT_WRITE_ACTIONS.has(input.action)) return metadata;
    const fingerprint = computeContentFingerprint(this.database, input.subjectType, input.subjectId);
    return fingerprint ? { ...metadata, [AUDIT_CONTENT_FINGERPRINT_FIELD]: fingerprint } : metadata;
  }

  list(limit = 500): PersonalDataAuditRecord[] {
    const safeLimit = Math.min(Math.max(limit, 1), 5000);
    return this.database.prepare<DatabaseRow>('SELECT * FROM personal_data_audit_log ORDER BY sequence DESC LIMIT ?').all(safeLimit).map(mapAudit);
  }

  listForSubject(subjectType: string, subjectId?: string, limit = 500): PersonalDataAuditRecord[] {
    const safeLimit = Math.min(Math.max(limit, 1), 5000);
    if (subjectId) {
      return this.database.prepare<DatabaseRow>(`
        SELECT * FROM personal_data_audit_log
        WHERE subject_type = ? AND subject_id = ?
        ORDER BY sequence DESC
        LIMIT ?
      `).all(subjectType, subjectId, safeLimit).map(mapAudit);
    }
    return this.database.prepare<DatabaseRow>(`
      SELECT * FROM personal_data_audit_log
      WHERE subject_type = ?
      ORDER BY sequence DESC
      LIMIT ?
    `).all(subjectType, safeLimit).map(mapAudit);
  }

  listForCase(caseId: string, limit = 500): PersonalDataAuditRecord[] {
    const safeLimit = Math.min(Math.max(limit, 1), 5000);
    return this.database.prepare<DatabaseRow>(`
      SELECT * FROM personal_data_audit_log
      WHERE case_id = ?
      ORDER BY sequence DESC
      LIMIT ?
    `).all(caseId, safeLimit).map(mapAudit);
  }

  verifyChain(rows?: AuditChainRowInput[]): PersonalDataAuditChainStatus {
    const context = auditIntegrityKeys.get(this.database);
    const auditRows: Iterable<AuditChainRowInput> = rows ?? this.databaseAuditRows();
    const macIssues: AuditChainIssue[] = [];
    let anchorRowHash: string | undefined;
    const checkedRows = function* (): IterableIterator<AuditChainRowInput> {
      for (const row of auditRows) {
        if (row.sequence === context?.anchorSequence) anchorRowHash = row.entryHash;
        if (context && !(row.sequence <= context.legacyMaxSequence && !row.entryMac)) {
          const expected = auditEntryMac(context.key, row.id ?? '', row.sequence, row.entryHash);
          const actual = row.entryMac ?? '';
          if (!/^[a-f0-9]{64}$/i.test(actual) || !timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'))) {
            macIssues.push({ kind: 'entry_mac_mismatch', sequence: row.sequence, message: `Audit-Prüfwert bei Sequenz ${row.sequence} stimmt nicht.` });
          }
        }
        yield row;
      }
    };
    const status = verifyAuditHashChain(checkedRows(), context?.legacyMaxSequence);
    if (context) {
      if (context.anchorSequence !== undefined) {
        const actualHash = context.anchorSequence === 0 ? PERSONAL_DATA_AUDIT_GENESIS_HASH : anchorRowHash;
        if (actualHash !== context.anchorHash || context.anchorSequence > status.checked) {
          status.issues.push({ kind: 'anchor_mismatch', sequence: context.anchorSequence, message: 'Audit-Kettenkopf stimmt nicht mit dem geschützten Vertrauensanker überein.' });
        }
      }
      status.issues.push(...macIssues);
      status.ok = status.issues.length === 0;
      status.firstBrokenSequence = status.issues[0]?.sequence;
    }
    return status;
  }

  private *databaseAuditRows(): IterableIterator<AuditChainRowInput> {
    const statement = this.database.prepare<DatabaseRow>(`
      SELECT id, sequence, occurred_at, actor, action, subject_type, subject_id, case_id,
             purpose, metadata_json, previous_hash, entry_hash, entry_mac
      FROM personal_data_audit_log ORDER BY sequence ASC
    `);
    for (const row of statement.iterate?.() ?? statement.all()) yield mapChainRow(row);
  }

  async verifyChainInBatches(batchSize = 500, signal?: AbortSignal): Promise<PersonalDataAuditChainStatus> {
    const context = auditIntegrityKeys.get(this.database);
    const maximumSequence = Number(this.database.prepare<{ sequence: number }>(
      'SELECT sequence FROM personal_data_audit_log ORDER BY sequence DESC LIMIT 1'
    ).get()?.sequence ?? 0);
    const verifier = new AuditHashChainVerifier(context?.legacyMaxSequence);
    const macIssues: AuditChainIssue[] = [];
    let anchorRowHash: string | undefined;
    let lastReadSequence = 0;
    const safeBatchSize = Math.min(Math.max(Math.floor(batchSize), 1), 2000);
    const statement = this.database.prepare<DatabaseRow>(`
      SELECT id, sequence, occurred_at, actor, action, subject_type, subject_id, case_id,
             purpose, metadata_json, previous_hash, entry_hash, entry_mac
      FROM personal_data_audit_log
      WHERE sequence > ? AND sequence <= ? ORDER BY sequence ASC LIMIT ?
    `);
    while (lastReadSequence < maximumSequence) {
      if (signal?.aborted) throw new Error('Audit-Prüfung abgebrochen.');
      const rows = statement.all(lastReadSequence, maximumSequence, safeBatchSize);
      if (rows.length === 0) break;
      for (const databaseRow of rows) {
        const row = mapChainRow(databaseRow);
        verifier.add(row);
        if (row.sequence === context?.anchorSequence) anchorRowHash = row.entryHash;
        if (context && !(row.sequence <= context.legacyMaxSequence && !row.entryMac)) {
          const expected = auditEntryMac(context.key, row.id ?? '', row.sequence, row.entryHash);
          const actual = row.entryMac ?? '';
          if (!/^[a-f0-9]{64}$/i.test(actual) || !timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'))) {
            macIssues.push({ kind: 'entry_mac_mismatch', sequence: row.sequence, message: `Audit-Prüfwert bei Sequenz ${row.sequence} stimmt nicht.` });
          }
        }
      }
      lastReadSequence = Number(rows[rows.length - 1].sequence);
      await new Promise<void>((resolve) => setImmediate(resolve));
    }
    const status = verifier.result();
    if (lastReadSequence !== maximumSequence) {
      status.issues.push({ kind: 'sequence_gap', sequence: maximumSequence, message: 'Audit-Kettenende konnte nicht vollständig gelesen werden.' });
    }
    if (context?.anchorSequence !== undefined) {
      const actualHash = context.anchorSequence === 0 ? PERSONAL_DATA_AUDIT_GENESIS_HASH : anchorRowHash;
      if (actualHash !== context.anchorHash || context.anchorSequence > status.checked) {
        status.issues.push({ kind: 'anchor_mismatch', sequence: context.anchorSequence, message: 'Audit-Kettenkopf stimmt nicht mit dem geschützten Vertrauensanker überein.' });
      }
    }
    status.issues.push(...macIssues);
    status.ok = status.issues.length === 0;
    status.firstBrokenSequence = status.issues[0]?.sequence;
    return status;
  }

  verifyTailFromCheckpoint(sequence: number, entryHash: string): PersonalDataAuditChainStatus {
    const context = auditIntegrityKeys.get(this.database);
    const verifier = new AuditHashChainVerifier(context?.legacyMaxSequence, sequence + 1, entryHash);
    const issues: AuditChainIssue[] = [];
    const checkpointHash = sequence === 0 ? PERSONAL_DATA_AUDIT_GENESIS_HASH
      : this.database.prepare<{ entry_hash: string }>('SELECT entry_hash FROM personal_data_audit_log WHERE sequence = ?').get(sequence)?.entry_hash;
    if (checkpointHash !== entryHash) {
      issues.push({ kind: 'anchor_mismatch', sequence, message: 'Der bereits geprüfte Audit-Kettenkopf wurde verändert.' });
    }
    const statement = this.database.prepare<DatabaseRow>(`
      SELECT id, sequence, occurred_at, actor, action, subject_type, subject_id, case_id,
             purpose, metadata_json, previous_hash, entry_hash, entry_mac
      FROM personal_data_audit_log WHERE sequence > ? ORDER BY sequence ASC
    `);
    for (const databaseRow of statement.iterate?.(sequence) ?? statement.all(sequence)) {
      const row = mapChainRow(databaseRow);
      verifier.add(row);
      if (context && !(row.sequence <= context.legacyMaxSequence && !row.entryMac)) {
        const expected = auditEntryMac(context.key, row.id ?? '', row.sequence, row.entryHash);
        const actual = row.entryMac ?? '';
        if (!/^[a-f0-9]{64}$/i.test(actual) || !timingSafeEqual(Buffer.from(expected, 'hex'), Buffer.from(actual, 'hex'))) {
          issues.push({ kind: 'entry_mac_mismatch', sequence: row.sequence, message: `Audit-Prüfwert bei Sequenz ${row.sequence} stimmt nicht.` });
        }
      }
    }
    const status = verifier.result();
    const maximumSequence = Number(this.database.prepare<{ sequence: number }>(
      'SELECT sequence FROM personal_data_audit_log ORDER BY sequence DESC LIMIT 1'
    ).get()?.sequence ?? 0);
    if ((status.lastSequence ?? sequence) !== maximumSequence || (context && maximumSequence < context.highestSequenceSeen)) {
      issues.push({ kind: 'sequence_gap', sequence: maximumSequence, message: 'Audit-Kettenende konnte nicht vollständig gelesen werden.' });
    }
    status.issues.push(...issues);
    status.ok = status.issues.length === 0;
    status.firstBrokenSequence = status.issues[0]?.sequence;
    return status;
  }

  integritySummary(): PersonalDataAuditChainStatus & { readEvents: number; changeEvents: number; exportEvents: number } {
    const status = this.verifyChain();
    const readEvents = Number(this.database.prepare<DatabaseRow>(`SELECT COUNT(*) AS value FROM personal_data_audit_log WHERE action IN ('read', 'search', 'open')`).get()?.value ?? 0);
    const changeEvents = Number(this.database.prepare<DatabaseRow>(`SELECT COUNT(*) AS value FROM personal_data_audit_log WHERE action IN ('create', 'update', 'delete', 'anonymize', 'restore', 'import')`).get()?.value ?? 0);
    const exportEvents = Number(this.database.prepare<DatabaseRow>(`SELECT COUNT(*) AS value FROM personal_data_audit_log WHERE action IN ('export', 'backup')`).get()?.value ?? 0);
    return { ...status, readEvents, changeEvents, exportEvents };
  }
}
