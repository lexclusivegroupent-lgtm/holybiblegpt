// Writes batched SQL that seeds kjv_verses and kjv_fts from public/bible/kjv.json.
// Usage:
//   node scripts/seed-kjv-d1.mjs > /tmp/kjv-seed.sql
//   npx wrangler d1 execute holybiblegpt --remote --file /tmp/kjv-seed.sql
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chapters = JSON.parse(readFileSync(join(root, 'public/bible/kjv.json'), 'utf8'));

function sqlString(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

const lines = [
  'DELETE FROM kjv_fts;',
  'DELETE FROM kjv_verses;',
];

let batch = [];
function flush() {
  if (!batch.length) return;
  lines.push(`INSERT INTO kjv_verses (book, chapter, verse, text) VALUES\n${batch.join(',\n')};`);
  batch = [];
}

for (const chapter of chapters) {
  for (const verse of chapter.verses) {
    batch.push(`(${sqlString(chapter.book)}, ${Number(chapter.chapter)}, ${Number(verse.number)}, ${sqlString(verse.text)})`);
    if (batch.length >= 40) flush();
  }
}
flush();
lines.push('INSERT INTO kjv_fts (book, chapter, verse, text) SELECT book, chapter, verse, text FROM kjv_verses;');
process.stdout.write(`${lines.join('\n')}\n`);
