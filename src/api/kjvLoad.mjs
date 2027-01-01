// Loads the KJV for /api/ask. D1 is optional. If the kjv_verses table is
// missing or empty, the bundled JSON is used and the request still succeeds.

import { createKjvStore, storeFromRows } from '../../services/kjvStore.mjs';
import { KJV_VERSE_COUNT } from '../../data/kjvMeta.mjs';
import { bundledBiblePath, usableTranslation } from '../../services/bibleVersions.mjs';

let cachedJsonStore = null;
const cachedVersionStores = new Map();

function missingTable(error) {
  return /no such table/i.test(String(error?.message || error));
}

async function loadFromD1(db) {
  if (!db || typeof db.prepare !== 'function') return null;
  try {
    const countRow = await db.prepare('SELECT COUNT(*) AS n FROM kjv_verses').bind().first();
    const count = Number(countRow?.n ?? countRow?.['COUNT(*)'] ?? 0);
    if (count !== KJV_VERSE_COUNT) return null;
    const result = await db.prepare(
      'SELECT book, chapter, verse, text FROM kjv_verses ORDER BY rowid',
    ).bind().all();
    const rows = result?.results ?? [];
    if (rows.length !== KJV_VERSE_COUNT) return null;
    return storeFromRows(rows);
  } catch (error) {
    if (missingTable(error)) return null;
    console.warn(JSON.stringify({ message: 'kjv d1 lookup skipped' }));
    return null;
  }
}

async function loadFromAssets(env, request) {
  if (cachedJsonStore?.verseCount === KJV_VERSE_COUNT) return cachedJsonStore;
  if (!env?.ASSETS || typeof env.ASSETS.fetch !== 'function') return null;
  try {
    const url = new URL('/bible/kjv.json', request?.url || 'https://holybiblegpt.com');
    const response = await env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' }));
    if (!response?.ok) return null;
    const chapters = await response.json();
    const store = createKjvStore(chapters);
    if (store.verseCount === KJV_VERSE_COUNT) cachedJsonStore = store;
    return store.verseCount ? store : null;
  } catch {
    console.warn(JSON.stringify({ message: 'kjv asset lookup skipped' }));
    return null;
  }
}

async function loadFromDisk() {
  if (cachedJsonStore?.verseCount === KJV_VERSE_COUNT) return cachedJsonStore;
  try {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
    const chapters = JSON.parse(readFileSync(join(root, 'public/bible/kjv.json'), 'utf8'));
    const store = createKjvStore(chapters);
    if (store.verseCount === KJV_VERSE_COUNT) cachedJsonStore = store;
    return store.verseCount ? store : null;
  } catch {
    return null;
  }
}

export async function loadKjvStore(env, request, deps = {}) {
  if (deps.kjvStore) return deps.kjvStore;
  if (typeof deps.loadKjvStore === 'function') return deps.loadKjvStore(env, request);
  const fromD1 = await loadFromD1(env?.DB);
  if (fromD1) return fromD1;
  const fromAssets = await loadFromAssets(env, request);
  if (fromAssets) return fromAssets;
  // Node tests and local tooling can read the committed file. The Worker
  // uses ASSETS in production, so a missing table never blocks an answer.
  return loadFromDisk();
}

async function loadVersionFromAssets(translation, env, request) {
  const cached = cachedVersionStores.get(translation);
  if (cached?.verseCount) return cached;
  const path = bundledBiblePath(translation);
  if (!path) return null;
  if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
    try {
      const url = new URL(path, request?.url || 'https://holybiblegpt.com');
      const response = await env.ASSETS.fetch(new Request(url.toString(), { method: 'GET' }));
      if (response?.ok) {
        const store = createKjvStore(await response.json());
        if (store.verseCount) cachedVersionStores.set(translation, store);
        return store.verseCount ? store : null;
      }
    } catch {
      console.warn(JSON.stringify({ message: `${translation} asset lookup skipped` }));
    }
  }
  try {
    const { readFileSync } = await import('node:fs');
    const { dirname, join } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
    const chapters = JSON.parse(readFileSync(join(root, `public${path}`), 'utf8'));
    const store = createKjvStore(chapters);
    if (store.verseCount) cachedVersionStores.set(translation, store);
    return store.verseCount ? store : null;
  } catch {
    return null;
  }
}

export async function loadBibleStore(translation, env, request, deps = {}) {
  const usable = usableTranslation(translation);
  if (usable === 'KJV') return loadKjvStore(env, request, deps);
  if (deps.bibleStores?.[usable]) return deps.bibleStores[usable];
  if (typeof deps.loadBibleStore === 'function') return deps.loadBibleStore(usable, env, request);
  return loadVersionFromAssets(usable, env, request);
}

export function resetKjvCache() {
  cachedJsonStore = null;
  cachedVersionStores.clear();
}

export async function rankedD1Search(db, terms, limit = 5) {
  if (!db || typeof db.prepare !== 'function' || !terms?.length) return [];
  const query = terms.map((term) => `"${String(term).replace(/"/g, '')}"`).join(' OR ');
  try {
    const result = await db.prepare(
      `SELECT book, chapter, verse, text FROM kjv_fts WHERE kjv_fts MATCH ? ORDER BY rank LIMIT ?`,
    ).bind(query, limit).all();
    return (result?.results ?? []).map((row) => ({
      book: row.book,
      chapter: String(row.chapter),
      start: Number(row.verse),
      end: Number(row.verse),
      capped: false,
    }));
  } catch (error) {
    if (missingTable(error)) return [];
    return [];
  }
}
