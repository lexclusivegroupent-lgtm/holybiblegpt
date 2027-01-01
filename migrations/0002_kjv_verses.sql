-- Optional KJV cache and full-text search. The Worker falls back to
-- public/bible/kjv.json when this table is missing or empty.
-- Apply with: npx wrangler d1 migrations apply holybiblegpt --remote

CREATE TABLE IF NOT EXISTS kjv_verses (
  book TEXT NOT NULL,
  chapter INTEGER NOT NULL,
  verse INTEGER NOT NULL,
  text TEXT NOT NULL,
  PRIMARY KEY (book, chapter, verse)
);

CREATE VIRTUAL TABLE IF NOT EXISTS kjv_fts USING fts5(
  book,
  chapter,
  verse,
  text
);
