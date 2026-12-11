import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { SBV_CONTROL_PROTOCOLS_REQUIRED_COLUMNS } from '../../../services/appSchema';
import { evaluateDatabaseIntegrity } from '../../../services/databaseIntegrityService';
import type { DatabaseAdapter } from '../../../services/databaseService';
import { MigrationService } from '../../../services/migrationService';
import { openTestDatabase } from '../../helpers/openTestDatabase';

function migrate(db: DatabaseAdapter) {
  return new MigrationService(db, path.resolve('database/schema.sql'), path.resolve('database/migrations')).migrate();
}

function columns(db: DatabaseAdapter): string[] {
  return db.prepare<{ name: string }>("SELECT name FROM pragma_table_info('sbv_control_protocols')").all().map((row) => row.name);
}

describe('SBV-Steuerungsprotokolle: Schema-Reparatur', () => {
  it('meldet eine fehlende Wiedervorlage-Spalte und repariert sie beim nächsten Start ohne Datenverlust', async () => {
    const db = await openTestDatabase();
    try {
      migrate(db);
      expect(columns(db)).toEqual(expect.arrayContaining([...SBV_CONTROL_PROTOCOLS_REQUIRED_COLUMNS]));

      const now = '2026-12-01T10:00:00.000Z';
      db.prepare(`INSERT INTO sbv_control_protocols (id, title, partner, topic, meeting_at, status, created_at, updated_at)
        VALUES ('protocol-1', 'Quartalsgespräch', 'arbeitgeber', 'inklusion', ?, 'offen', ?, ?)`).run(now, now, now);
      db.exec('DROP INDEX idx_sbv_control_protocols_follow_up');
      db.exec('ALTER TABLE sbv_control_protocols DROP COLUMN follow_up_due_at');
      expect(evaluateDatabaseIntegrity(db).ok).toBe(false);

      const result = migrate(db);

      expect(result.diagnostics).toContain('SBV-Steuerungsprotokoll-Schema wurde auf Stand 0040 repariert.');
      expect(columns(db)).toContain('follow_up_due_at');
      expect(db.prepare("SELECT name FROM sqlite_master WHERE name = 'idx_sbv_control_protocols_follow_up'").get()).toBeDefined();
      expect(db.prepare('SELECT id, title FROM sbv_control_protocols').all()).toEqual([{ id: 'protocol-1', title: 'Quartalsgespräch' }]);
      expect(evaluateDatabaseIntegrity(db).ok).toBe(true);
    } finally {
      db.close();
    }
  });
});
