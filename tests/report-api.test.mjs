import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { handleApi } from '../src/api/router.mjs';

function sqliteDb() {
  const db = new DatabaseSync(':memory:');
  return {
    prepare(sql) {
      return {
        bind(...params) {
          const stmt = db.prepare(sql);
          return {
            async first() { return stmt.get(...params) ?? null; },
            async run() {
              const info = stmt.run(...params);
              return { meta: { changes: info.changes } };
            },
            async all() { return { results: stmt.all(...params) }; },
          };
        },
      };
    },
    raw: db,
  };
}

function report(body, origin = 'https://holybiblegpt.com') {
  return new Request('https://holybiblegpt.com/api/report', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify(body),
  });
}

test('an AI answer report is stored in D1', async () => {
  const DB = sqliteDb();
  const res = await handleApi(report({
    reason: 'Inaccurate Reference',
    note: 'The quote did not match.',
    answer: 'SCRIPTURE\n"Jesus wept."\n— John 11:35 (KJV)',
    page: '/study',
  }), { DB });
  assert.equal(res.status, 200);
  const payload = await res.json();
  assert.equal(payload.ok, true);
  const row = DB.raw.prepare('SELECT reason, note, page FROM ai_reports WHERE id = ?').get(payload.id);
  assert.equal(row.reason, 'Inaccurate Reference');
  assert.equal(row.page, '/study');
});

test('a report from another origin is rejected', async () => {
  const res = await handleApi(report({ note: 'nope', answer: 'x' }, 'https://evil.example'), { DB: sqliteDb() });
  assert.equal(res.status, 403);
});
