import { openStore } from './d1kv.mjs';
import { json, readJson } from './responses.mjs';

const REASONS = new Set([
  'Inaccurate Reference',
  'Confusing AI Response',
  'Technical Bug',
  'Content Concern',
  'Other',
  'Inaccurate Reference',
  'Confusing',
]);

const CREATE_SQL = `CREATE TABLE IF NOT EXISTS ai_reports (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  reason TEXT NOT NULL,
  note TEXT NOT NULL,
  answer TEXT NOT NULL,
  page TEXT NOT NULL
)`;

function clip(value, max) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

async function ensureTable(db) {
  await db.prepare(CREATE_SQL).bind().run();
}

export async function handleReportApi(request, env, deps = {}) {
  const url = new URL(request.url);
  if (url.pathname !== '/api/report') return null;
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, { Allow: 'POST' });

  const origin = request.headers.get('origin');
  if (origin) {
    try {
      if (new URL(origin).host !== url.host) return json({ error: 'Forbidden' }, 403);
    } catch {
      return json({ error: 'Forbidden' }, 403);
    }
  }

  const body = await readJson(request, 12_000);
  if (body?.tooLarge || body?.invalid) return json({ error: 'That report could not be saved.' }, 400);

  const reason = clip(body.reason, 80) || 'Other';
  const note = clip(body.note, 2000);
  const answer = clip(body.answer, 4000);
  const page = clip(body.page, 200) || '/';
  if (!note && !answer) return json({ error: 'Please describe what looks wrong.' }, 400);

  const db = deps.db ?? env?.DB;
  if (!db || typeof db.prepare !== 'function') {
    return json({ error: 'Reports cannot be stored right now. Please try again later.' }, 503);
  }

  try {
    await ensureTable(db);
    const id = crypto.randomUUID();
    await db.prepare(
      'INSERT INTO ai_reports (id, created_at, reason, note, answer, page) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(id, new Date().toISOString(), reason, note, answer, page).run();
    return json({ ok: true, id });
  } catch (error) {
    // Last fallback: the existing app_kv table is already on the production database.
    try {
      const store = deps.kv ?? await openStore(env);
      if (!store) throw error;
      const id = crypto.randomUUID();
      await store.set(`report:${id}`, {
        createdAt: new Date().toISOString(),
        reason,
        note,
        answer,
        page,
      });
      return json({ ok: true, id });
    } catch {
      console.error(JSON.stringify({ message: 'report store failed' }));
      return json({ error: 'Reports cannot be stored right now. Please try again later.' }, 503);
    }
  }
}

export { REASONS };
