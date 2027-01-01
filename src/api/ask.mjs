import { json, readJson } from './responses.mjs';
import { loadKjvStore, rankedD1Search } from './kjvLoad.mjs';
import {
  KEYWORD_REASON,
  capNotes,
  extractSearchTerms,
  formatRetrievedBlock,
  keywordRetrieval,
  planRetrieval,
  stripClientScripture,
  verifyAndFixQuotations,
} from '../../services/scriptureGrounding.mjs';
import { indexChapters } from '../../services/scriptureSearch.mjs';

// POST /api/ask — the study helper for everyone, no account needed.
//
// Runs on Cloudflare Workers AI (binding AI in wrangler.jsonc). The system
// prompt is built here from the chosen mode (deps.buildSystemPrompt), so a
// caller can only send the conversation, never its own instructions.
// Scripture is retrieved on the server from the stored KJV. A client-supplied
// RETRIEVED SCRIPTURE block is ignored.
//
// Limits: AI_RATE_LIMITER (per IP) and AI_GLOBAL_RATE_LIMITER (whole site)
// are Workers rate limiting bindings. Missing bindings skip that check.
// The question text is never logged.

export const ASK_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
export const ASK_MAX_TOKENS = 900;
export const ASK_TEMPERATURE = 0.3;

const BODY_LIMIT = 48_000;
const MAX_MESSAGES = 12;
const MAX_MESSAGE_CHARS = 12_000;
const MAX_TOTAL_CHARS = 32_000;

const MODES = new Set([
  'chat', 'simplify', 'deep_study', 'cross_reference', 'word_study', 'apply',
  'context', 'daily_plan', 'kids', 'prayer_help', 'theologian',
  'chapter_overview', 'genre', 'historical',
]);
const TRANSLATIONS = new Set(['KJV', 'WEB', 'ESV']);

export const ASK_ERRORS = {
  rateLimited: {
    code: 'rate_limited',
    error: 'You are asking faster than the free study helper allows. Please wait a minute and try again.',
  },
  busy: {
    code: 'busy',
    error: 'The study helper is busy right now. Please wait a minute and try again.',
  },
  quota: {
    code: 'daily_limit',
    error: "The free study helper has reached today's limit. Please try again later. You can still read and search the whole Bible.",
  },
  unavailable: {
    code: 'unavailable',
    error: 'The study helper is unavailable right now. Please try again in a moment. You can still read and search the whole Bible.',
  },
  invalid: {
    code: 'invalid',
    error: 'That question could not be sent. Please shorten it and try again.',
  },
};

function errorResponse(kind, status, extraHeaders) {
  return json(ASK_ERRORS[kind], status, extraHeaders);
}

function sameSite(request, url) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    return new URL(origin).host === url.host;
  } catch {
    return false;
  }
}

export function clientKey(request) {
  return request.headers.get('cf-connecting-ip')
    || request.headers.get('x-real-ip')
    || 'unknown';
}

// Returns { ok, mode, translation, kidsMode, history } or { ok: false }.
export function parseAskBody(body) {
  if (!body || typeof body !== 'object') return { ok: false };
  const mode = MODES.has(body.mode) ? body.mode : 'chat';
  const translation = TRANSLATIONS.has(body.translation) ? body.translation : 'KJV';
  const kidsMode = body.kidsMode === true || mode === 'kids';
  if (!Array.isArray(body.messages) || body.messages.length === 0) return { ok: false };

  const history = [];
  for (const item of body.messages.slice(-MAX_MESSAGES)) {
    if (!item || (item.role !== 'user' && item.role !== 'assistant')) return { ok: false };
    if (typeof item.content !== 'string') return { ok: false };
    const raw = item.content.trim();
    const content = item.role === 'user' ? stripClientScripture(raw) : raw;
    if (!content) continue;
    if (content.length > MAX_MESSAGE_CHARS) return { ok: false };
    history.push({ role: item.role, content });
  }
  if (!history.length || history[history.length - 1].role !== 'user') return { ok: false };

  // Drop the oldest turns until the total fits. The question itself stays.
  let total = history.reduce((sum, m) => sum + m.content.length, 0);
  while (total > MAX_TOTAL_CHARS && history.length > 1) {
    total -= history.shift().content.length;
  }
  if (total > MAX_TOTAL_CHARS) return { ok: false };
  while (history.length && history[0].role !== 'user') history.shift();

  const readingContext = typeof body.readingContext === 'string' ? body.readingContext.trim().slice(0, 80) : '';
  return { ok: true, mode, translation, kidsMode, history, readingContext };
}

function textFromAiEvent(data) {
  if (!data || data === '[DONE]') return '';
  try {
    const parsed = JSON.parse(data);
    const delta = parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.text;
    if (typeof delta === 'string') return delta;
    const piece = parsed?.response;
    if (typeof piece === 'string') return piece;
    if (typeof piece === 'number' && Number.isFinite(piece)) return String(piece);
    return '';
  } catch {
    return '';
  }
}

async function readAiText(stream) {
  if (stream instanceof ReadableStream) {
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let full = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n/);
      buffer = events.pop() ?? '';
      for (const line of events) {
        if (!line.startsWith('data:')) continue;
        full += textFromAiEvent(line.slice(5).trim());
      }
    }
    if (buffer.startsWith('data:')) full += textFromAiEvent(buffer.slice(5).trim());
    return full;
  }
  return stream?.response ?? stream?.choices?.[0]?.message?.content ?? '';
}

function sseResponse(text, extraHeaders) {
  const payload = `data: ${JSON.stringify({ response: text })}\n\ndata: [DONE]\n\n`;
  return new Response(payload, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-AI-Model': ASK_MODEL,
      ...extraHeaders,
    },
  });
}

async function retrieveForQuestion(question, readingContext, translation, store, env) {
  const lookupCount = store ? (book, chapter) => store.verseCountFor(book, chapter) : undefined;
  let plan = planRetrieval(question, readingContext, lookupCount);
  if (!plan.items.length && store) {
    const index = indexChapters(
      [...store.chapters.entries()].map(([key, verses]) => {
        const [book, chapter] = key.split('|');
        return { book, chapter, verses };
      }),
    );
    let items = keywordRetrieval(question, index);
    if (!items.length) {
      items = await rankedD1Search(env?.DB, extractSearchTerms(question));
    }
    if (items.length) plan = { reason: KEYWORD_REASON, items };
  }

  const usable = translation === 'WEB' ? 'WEB' : 'KJV';
  const lines = [];
  let count = 0;
  for (const item of plan.items) {
    if (count >= 25) break;
    let verses = [];
    if (usable === 'KJV' && store) {
      verses = store.chapterVerses(item.book, item.chapter);
    } else if (usable === 'WEB') {
      verses = await fetchWebChapter(item.book, item.chapter);
      if (!verses.length && store) verses = store.chapterVerses(item.book, item.chapter);
    }
    for (const verse of verses) {
      if (verse.number < item.start || verse.number > item.end) continue;
      const label = usable === 'WEB' && verses.length ? 'WEB' : 'KJV';
      lines.push(`"${verse.text}"\n— ${item.book} ${item.chapter}:${verse.number} (${label})`);
      count += 1;
      if (count >= 25) break;
    }
  }
  return {
    plan,
    block: formatRetrievedBlock(usable === 'WEB' && translation === 'WEB' ? 'WEB' : 'KJV', lines, plan.reason, capNotes(plan.items)),
  };
}

async function fetchWebChapter(book, chapter) {
  try {
    const url = `https://bible-api.com/${encodeURIComponent(book)}%20${encodeURIComponent(chapter)}?translation=web`;
    const res = await fetch(url);
    if (!res.ok) return [];
    const data = await res.json();
    if (!Array.isArray(data.verses)) return [];
    return data.verses.map((verse) => ({ number: Number(verse.verse), text: String(verse.text || '').trim() }));
  } catch {
    return [];
  }
}

function classifyAiError(err) {
  const raw = String(err?.message ?? err ?? '').toLowerCase();
  if (raw.includes('4006') || raw.includes('neuron') || raw.includes('daily free allocation') || raw.includes('quota')) {
    return { kind: 'quota', status: 503 };
  }
  if (raw.includes('3040') || raw.includes('capacity') || raw.includes('429') || raw.includes('too many')) {
    return { kind: 'busy', status: 503 };
  }
  return { kind: 'unavailable', status: 502 };
}

// Backup limit inside this Worker instance: the same IP may ask
// LOCAL_LIMIT questions per minute on one instance. The rate limiting binding
// is the main limit, but its counts are approximate and update in the
// background, so a fast burst can get through it.
export const LOCAL_LIMIT = 6;
const LOCAL_WINDOW_MS = 60_000;
const LOCAL_MAX_KEYS = 5_000;
const localHits = new Map();

export function localLimit(key, now = Date.now()) {
  const recent = (localHits.get(key) ?? []).filter((t) => now - t < LOCAL_WINDOW_MS);
  if (recent.length >= LOCAL_LIMIT) {
    localHits.set(key, recent);
    return false;
  }
  recent.push(now);
  localHits.delete(key);
  localHits.set(key, recent);
  while (localHits.size > LOCAL_MAX_KEYS) localHits.delete(localHits.keys().next().value);
  return true;
}

export function resetLocalLimit() {
  localHits.clear();
}

// Returns 'ok', 'limited', 'error', or 'off'. Only 'limited' blocks.
async function checkLimit(limiter, key, name) {
  if (!limiter) return 'off';
  try {
    const outcome = await limiter.limit({ key });
    if (outcome && outcome.success === false) {
      console.log(JSON.stringify({ message: 'ask rate limited', limiter: name }));
      return 'limited';
    }
    return 'ok';
  } catch (err) {
    // A limiter outage should not take the study helper down.
    console.warn(JSON.stringify({ message: 'ask rate limiter failed', limiter: name, error: String(err?.message ?? err).slice(0, 120) }));
    return 'error';
  }
}

export async function handleAskApi(request, env, deps = {}) {
  const url = new URL(request.url);
  if (url.pathname !== '/api/ask') return null;

  if (request.method !== 'POST') {
    return json({ error: 'Method not allowed' }, 405, { Allow: 'POST' });
  }
  if (!sameSite(request, url)) {
    return json({ error: 'Forbidden' }, 403);
  }

  const ai = env?.AI;
  const buildSystemPrompt = deps.buildSystemPrompt;
  if (!ai || typeof ai.run !== 'function' || typeof buildSystemPrompt !== 'function') {
    return errorResponse('unavailable', 503);
  }

  let ipLimit = await checkLimit(env.AI_RATE_LIMITER, `ask:${clientKey(request)}`, 'ip');
  if (ipLimit !== 'limited' && !localLimit(clientKey(request))) {
    console.log(JSON.stringify({ message: 'ask rate limited', limiter: 'local' }));
    ipLimit = 'limited';
  }
  const limitHeader = { 'X-Ask-Limit': `ip=${ipLimit}` };
  if (ipLimit === 'limited') {
    return errorResponse('rateLimited', 429, { 'Retry-After': '60', ...limitHeader });
  }
  const siteLimit = await checkLimit(env.AI_GLOBAL_RATE_LIMITER, 'ask:all', 'site');
  limitHeader['X-Ask-Limit'] += `, site=${siteLimit}`;
  if (siteLimit === 'limited') {
    return errorResponse('busy', 429, { 'Retry-After': '60', ...limitHeader });
  }

  const body = await readJson(request, BODY_LIMIT);
  if (body?.tooLarge) return errorResponse('invalid', 413);
  if (body?.invalid) return errorResponse('invalid', 400);
  const parsed = parseAskBody(body);
  if (!parsed.ok) return errorResponse('invalid', 400);

  const store = await loadKjvStore(env, request, deps);
  const last = parsed.history[parsed.history.length - 1];
  const retrieved = await retrieveForQuestion(
    last.content,
    parsed.readingContext,
    parsed.translation,
    store,
    env,
  );
  const groundedHistory = parsed.history.map((message, index) => (
    index === parsed.history.length - 1
      ? { ...message, content: `${message.content}\n\n${retrieved.block}` }
      : message
  ));

  const messages = [
    { role: 'system', content: buildSystemPrompt(parsed.mode, parsed.translation, parsed.kidsMode) },
    ...groundedHistory,
  ];

  const started = Date.now();
  try {
    const stream = await ai.run(ASK_MODEL, {
      messages,
      stream: true,
      max_tokens: ASK_MAX_TOKENS,
      temperature: ASK_TEMPERATURE,
    });
    console.log(JSON.stringify({ message: 'ask started', mode: parsed.mode, turns: parsed.history.length, ms: Date.now() - started }));
    const raw = await readAiText(stream);
    if (!raw) return errorResponse('unavailable', 502);
    const lookup = async (book, chapter) => (store ? store.chapterVerses(book, chapter) : []);
    const checked = await verifyAndFixQuotations(raw, lookup, parsed.translation === 'WEB' ? 'WEB' : 'KJV');
    return sseResponse(checked.text, limitHeader);
  } catch (err) {
    const { kind, status } = classifyAiError(err);
    console.error(JSON.stringify({ message: 'ask failed', kind, ms: Date.now() - started }));
    return errorResponse(kind, status);
  }
}
