-- Fristen werden zentral berechnet und von den Vorgängen geführt; die nie genutzten Fristvorlagen entfallen.
DELETE FROM search_entries WHERE source_type = 'deadline_template';
DELETE FROM search_dirty_tables WHERE table_name = 'deadline_templates';
DROP INDEX IF EXISTS idx_deadline_templates_process_type;
DROP TABLE IF EXISTS deadline_templates;
