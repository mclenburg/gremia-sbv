import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { MigrationService } from '../../../services/migrationService';
import { openTestDatabase } from '../../helpers/openTestDatabase';

describe('Migration 0072: Fristvorlagen entfallen', () => {
  it('entfernt die Fristvorlagen aus einem 0071-Bestand, lässt Fristen unberührt und ist wiederholbar', async () => {
    const db = await openTestDatabase();
    try {
      db.exec(fs.readFileSync('database/schema.sql', 'utf8'));
      db.exec(fs.readFileSync('database/migrations/0003_deadline_center.sql', 'utf8').split('\n')
        .filter((line) => !line.startsWith('ALTER TABLE')).join('\n'));
      const now = '2026-12-01T10:00:00.000Z';
      db.prepare("INSERT INTO deadlines (id, title, due_at, status, created_at, updated_at) VALUES ('deadline-1', 'Frist', ?, 'open', ?, ?)").run(now, now, now);
      const migration = new MigrationService(db, path.resolve('database/schema.sql'), path.resolve('database/migrations'));

      expect(migration.migrate().currentSchemaVersion).toBe('0072');
      expect(migration.migrate().currentSchemaVersion).toBe('0072');
      expect(db.prepare("SELECT name FROM sqlite_master WHERE name LIKE '%deadline_templates%'").all()).toEqual([]);
      expect(db.prepare('SELECT id, title FROM deadlines').all()).toEqual([{ id: 'deadline-1', title: 'Frist' }]);
    } finally { db.close(); }
  });
});
