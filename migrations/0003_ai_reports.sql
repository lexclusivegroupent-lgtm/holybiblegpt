-- Reports of AI answers. The Worker also creates this table on first use
-- so a report can be stored before this migration is applied.
CREATE TABLE IF NOT EXISTS ai_reports (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT NOT NULL,
  answer TEXT NOT NULL,
  page TEXT NOT NULL
);
