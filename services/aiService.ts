
import { AppMode, Translation } from "../types";
import { getVerseText, groundUserMessage } from "./bibleService";
import { buildSystemPrompt } from "./aiPrompt";
import { checkQuotations, quotationNote } from "./scriptureGrounding.mjs";
import {
  classifySignInError,
  clearReturnPath,
  currentLocationPath,
  notifyAuthChanged,
  readReturnPath,
  rememberReturnPath,
} from "./authSession";

declare global {
  interface Window {
    puter?: {
      // Session token set by https://js.puter.com/v2/. Sent only to our API,
      // which checks it with Puter's whoami endpoint. Never log this value.
      authToken?: string;
      ai: {
        chat(
          messages: Array<{ role: string; content: string }> | string,
          options?: { model?: string; stream?: boolean }
        ): Promise<any>;
      };
      auth: {
        isSignedIn(): boolean;
        signIn(): Promise<void>;
        signOut(): Promise<void>;
        getUser(): Promise<{ username: string; email?: string }>;
      };
    };
    __puterLoadFailed?: boolean;
  }
}

// Puter.js is injected when a study feature needs it, not on first paint.
const loadPuterScript = () => {
  if (window.puter || document.querySelector('script[data-puter]')) return;
  const script = document.createElement('script');
  script.src = 'https://js.puter.com/v2/';
  script.async = true;
  script.dataset.puter = 'true';
  script.onerror = () => { window.__puterLoadFailed = true; };
  document.head.appendChild(script);
};

export const waitForPuter = (): Promise<NonNullable<typeof window.puter>> =>
  new Promise((resolve, reject) => {
    loadPuterScript();
    if (window.puter) { resolve(window.puter); return; }
    if (window.__puterLoadFailed) {
      reject(new Error(
        "The AI service could not load. Please check your internet connection and refresh."
      ));
      return;
    }
    let attempts = 0;
    const id = setInterval(() => {
      if (window.puter) {
        clearInterval(id);
        resolve(window.puter!);
      } else if (window.__puterLoadFailed) {
        clearInterval(id);
        reject(new Error(
          "The AI service could not load. Please check your internet connection and refresh."
        ));
      } else if (++attempts > 40) {
        clearInterval(id);
        reject(new Error(
          "AI service took too long to load. Please refresh the page and try again."
        ));
      }
    }, 200);
  });

export type PuterStatus = 'checking' | 'ready' | 'needs-signin' | 'load-failed';

// Check whether the user is authenticated with Puter (non-throwing)
export const getPuterAuthState = async (): Promise<PuterStatus> => {
  try {
    const puter = await waitForPuter();
    const signedIn = puter.auth?.isSignedIn?.() ?? false;
    console.log("[HolyBibleGPT] Puter auth state:", signedIn ? "signed-in" : "needs-signin");
    return signedIn ? 'ready' : 'needs-signin';
  } catch (e: any) {
    console.warn("[HolyBibleGPT] Puter load failed:", e?.message);
    return 'load-failed';
  }
};

// Token for server-side whoami. Null when Puter is signed out or still loading.
export const getPuterAuthToken = async (): Promise<string | null> => {
  try {
    const puter = await waitForPuter();
    const token = puter.authToken;
    return typeof token === 'string' && token.length > 0 ? token : null;
  } catch {
    return null;
  }
};

// One call opens Puter's sign-in and sign-up. The page stays put. If the
// provider sends the browser away and back, the saved path is restored on load.
export const signIntoPuter = async (): Promise<void> => {
  try {
    rememberReturnPath(currentLocationPath(), sessionStorage);
  } catch {
    // Storage can be blocked. Sign-in still opens on this page.
  }

  try {
    const puter = await waitForPuter();
    await puter.auth.signIn();
    if (!puter.auth.isSignedIn?.()) {
      try { clearReturnPath(sessionStorage); } catch { /* ignore */ }
      throw new Error('Sign-in did not finish. You can try again whenever you like.');
    }

    let saved: string | null = null;
    let here = '';
    try {
      here = currentLocationPath();
      saved = readReturnPath(sessionStorage);
      clearReturnPath(sessionStorage);
    } catch {
      saved = null;
    }
    notifyAuthChanged();
    if (saved && saved !== here) {
      window.location.assign(saved);
    }
  } catch (error) {
    try { clearReturnPath(sessionStorage); } catch { /* ignore */ }
    if (error instanceof Error && error.message.startsWith('Sign-in did not finish')) {
      throw error;
    }
    throw new Error(classifySignInError(error).message);
  }
};

// Returns true if the error message suggests the user needs to sign in
export const isAuthError = (message: string): boolean => {
  const lower = message.toLowerCase();
  return (
    lower.includes('sign in') ||
    lower.includes('unauthorized') ||
    lower.includes('unauthenticated') ||
    lower.includes('auth') ||
    lower.includes('pop-up') ||
    lower.includes('popup') ||
    lower.includes('blocked')
  );
};

// Wrap a promise with an absolute deadline
const withTimeout = <T>(promise: Promise<T>, ms: number, msg: string): Promise<T> =>
  new Promise((resolve, reject) => {
    const id = setTimeout(() => reject(new Error(msg)), ms);
    promise.then(
      v => { clearTimeout(id); resolve(v); },
      e => { clearTimeout(id); reject(e); }
    );
  });

// Turn raw Puter errors into clear, actionable user messages
const classifyError = (error: any): string => {
  const raw = (error?.message ?? String(error ?? '')).toLowerCase();

  if (
    raw.includes('sign in') || raw.includes('signin') || raw.includes('log in') ||
    raw.includes('login') || raw.includes('not logged') || raw.includes('unauthenticated') ||
    raw.includes('unauthorized') || raw.includes('authentication')
  ) {
    return 'The study helper needs a free account for that question. Use Sign in in the header, and allow the pop-up if the browser asks.';
  }

  if (raw.includes('popup') || raw.includes('pop-up') || raw.includes('window was blocked')) {
    return 'The sign-in window was blocked. Allow pop-ups for this site, then try Sign in again.';
  }

  if (raw.includes('rate') || raw.includes('limit') || raw.includes('quota') ||
      raw.includes('too many') || raw.includes('429')) {
    return 'AI is temporarily rate-limited. Please wait a moment and try again.';
  }

  if (raw.includes('network') || raw.includes('failed to fetch') ||
      raw.includes('connection') || raw.includes('offline')) {
    return 'Connection issue. Please check your internet connection and try again.';
  }

  if (raw.includes('timeout') || raw.includes('timed out')) {
    return 'The AI took too long to respond. Please try again.';
  }

  if (raw.includes('model') || raw.includes('404') || raw.includes('not found')) {
    return 'AI model is temporarily unavailable. Please try again in a moment.';
  }

  // Surface the raw message if it's short and legible
  if (error?.message && error.message.length > 0 && error.message.length < 200) {
    return `AI error: ${error.message}. Please try again.`;
  }

  return 'AI is temporarily unavailable. Please try again in a moment.';
};

// ── Server study helper (/api/ask, Workers AI) ──────────────────────────────
// Every visitor gets answers from the Worker, with no account and no pop-up.
// Puter is only a fallback for readers who are already signed in.

export class AskError extends Error {
  code: string;
  status: number;
  constructor(message: string, code: string, status: number) {
    super(message);
    this.name = 'AskError';
    this.code = code;
    this.status = status;
  }
}

const ASK_FIRST_BYTE_MS = 20_000;
const ASK_TOTAL_MS = 90_000;
const SERVER_UNAVAILABLE =
  'The study helper is unavailable right now. Please try again in a moment. You can still read and search the whole Bible.';

// Pull text out of one Workers AI stream event. Handles the classic
// {"response": "..."} shape and the OpenAI-style {"choices":[{"delta":...}]}.
export const textFromAiEvent = (data: string): string => {
  if (!data || data === '[DONE]') return '';
  try {
    const parsed = JSON.parse(data);
    // Prefer the OpenAI-style delta. Workers AI sometimes sends a number
    // token in "response" as a JSON number (41, not "41"), so keep numbers.
    const delta = parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.text;
    if (typeof delta === 'string') return delta;
    const piece = parsed?.response;
    if (typeof piece === 'string') return piece;
    if (typeof piece === 'number' && Number.isFinite(piece)) return String(piece);
    return '';
  } catch {
    return '';
  }
};

const askServer = async (
  body: Record<string, unknown>,
  onChunk: (text: string) => void
): Promise<string> => {
  const controller = new AbortController();
  let firstByte = false;
  const firstTimer = setTimeout(() => { if (!firstByte) controller.abort(); }, ASK_FIRST_BYTE_MS);
  const totalTimer = setTimeout(() => controller.abort(), ASK_TOTAL_MS);
  let fullText = '';
  // Repaint at most every 80 ms. One React update per token made long
  // answers finish seconds after the last token arrived on phones.
  let flushTimer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    if (flushTimer) { clearTimeout(flushTimer); flushTimer = null; }
    if (fullText) onChunk(fullText);
  };
  const scheduleFlush = () => {
    if (!flushTimer) flushTimer = setTimeout(flush, 80);
  };
  try {
    let res: Response;
    try {
      res = await fetch('/api/ask', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (e: any) {
      if (e?.name === 'AbortError') {
        throw new AskError('The study helper took too long to start. Please try again.', 'timeout', 0);
      }
      throw new AskError('Connection issue. Please check your internet connection and try again.', 'network', 0);
    }

    const type = res.headers.get('content-type') ?? '';
    if (!res.ok) {
      let message = SERVER_UNAVAILABLE;
      let code = 'unavailable';
      if (type.includes('application/json')) {
        try {
          const payload = await res.json();
          if (typeof payload?.error === 'string') message = payload.error;
          if (typeof payload?.code === 'string') code = payload.code;
        } catch { /* keep the default */ }
      }
      throw new AskError(message, code, res.status);
    }

    if (type.includes('application/json')) {
      const payload = await res.json();
      const text = typeof payload?.response === 'string' ? payload.response : '';
      if (!text.trim()) throw new AskError(SERVER_UNAVAILABLE, 'empty', res.status);
      firstByte = true;
      onChunk(text);
      return text;
    }

    if (!res.body) throw new AskError(SERVER_UNAVAILABLE, 'empty', res.status);
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      firstByte = true;
      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split(/\r?\n/);
      buffer = events.pop() ?? '';
      for (const line of events) {
        if (!line.startsWith('data:')) continue;
        const piece = textFromAiEvent(line.slice(5).trim());
        if (piece) {
          if (!fullText) { fullText = piece; flush(); continue; }
          fullText += piece;
          scheduleFlush();
        }
      }
    }
    if (buffer.startsWith('data:')) {
      const piece = textFromAiEvent(buffer.slice(5).trim());
      if (piece) fullText += piece;
    }
    flush();
    if (!fullText.trim()) throw new AskError(SERVER_UNAVAILABLE, 'empty', 200);
    return fullText;
  } catch (e: any) {
    if (e instanceof AskError) throw e;
    if (fullText.trim()) { flush(); return fullText; } // keep a partial answer if the stream broke late
    if (e?.name === 'AbortError') {
      throw new AskError('The study helper took too long to respond. Please try again.', 'timeout', 0);
    }
    throw new AskError(SERVER_UNAVAILABLE, 'stream', 0);
  } finally {
    if (flushTimer) clearTimeout(flushTimer);
    clearTimeout(firstTimer);
    clearTimeout(totalTimer);
  }
};

// True only when Puter is already loaded and signed in. Never loads Puter
// and never opens a sign-in window.
const puterAlreadySignedIn = (): boolean => {
  try {
    return Boolean(window.puter?.auth?.isSignedIn?.());
  } catch {
    return false;
  }
};

// Check the answer's quotations against the stored Bible. Any that do not
// match word for word get a short note at the end of the answer.
const withQuotationCheck = async (answer: string, translation: Translation): Promise<string> => {
  try {
    const usable = translation === Translation.BSB || translation === Translation.WEB || translation === Translation.ASV
      ? translation
      : Translation.KJV;
    const result = await checkQuotations(answer, async (book: string, chapter: string) => {
      const verses = await getVerseText(usable, book, chapter);
      return verses.filter(v => !v.isNotice).map(v => ({ number: v.number, text: v.text }));
    }, usable);
    return result.unverified.length ? `${answer}${quotationNote(result.unverified.length, usable)}` : answer;
  } catch {
    return answer;
  }
};

export const sendMessageStream = async (
  mode: AppMode,
  translation: Translation,
  kidsMode: boolean,
  history: { role: 'user' | 'assistant'; content: string }[],
  onChunk: (text: string) => void,
  readingContext?: string
): Promise<string> => {
  const cleanHistory = history.map((turn) => ({
    ...turn,
    content: turn.content.slice(0, 12_000),
  }));

  // ── Attempt 1: the site's own study helper (no account needed) ──────────
  // The Worker retrieves KJV text itself. The browser does not send a
  // scripture block, so a caller cannot inject verses into /api/ask.
  let serverError: AskError | null = null;
  try {
    const text = await askServer({
      mode,
      translation,
      kidsMode,
      readingContext,
      messages: cleanHistory.slice(-10),
    }, onChunk);
    const checked = await withQuotationCheck(text, translation);
    if (checked !== text) onChunk(checked);
    return checked;
  } catch (e: any) {
    serverError = e instanceof AskError ? e : new AskError(SERVER_UNAVAILABLE, 'unknown', 0);
    console.warn('[HolyBibleGPT] Study helper failed:', serverError.code, serverError.status);
  }

  // ── Attempt 2: Puter, only for readers already signed in ────────────────
  if (!puterAlreadySignedIn()) {
    throw new Error(serverError.message);
  }

  const groundedHistory = [...cleanHistory];
  const last = groundedHistory[groundedHistory.length - 1];
  if (last?.role === 'user') {
    groundedHistory[groundedHistory.length - 1] = {
      ...last,
      content: await groundUserMessage(last.content, translation, readingContext),
    };
  }

  const messages: Array<{ role: string; content: string }> = [
    { role: "system", content: buildSystemPrompt(mode, translation, kidsMode) },
    ...groundedHistory.map(h => ({ role: h.role, content: h.content })),
  ];

  const puter = window.puter!;
  try {
    const response = await withTimeout(
      puter.ai.chat(messages, { model: "gpt-4o-mini", stream: false }),
      30_000,
      'The AI took too long to respond. Please try again.'
    );

    const text =
      (response as any)?.message?.content?.[0]?.text ??
      (response as any)?.choices?.[0]?.message?.content ??
      (response as any)?.text ??
      String(response ?? "");

    if (text.trim()) {
      const checked = await withQuotationCheck(text, translation);
      onChunk(checked);
      return checked;
    }
    throw new Error("Empty response from AI");
  } catch (error: any) {
    console.error("[HolyBibleGPT] Fallback AI failed:", { message: error?.message, name: error?.name });
    // The study helper's own message is clearer than a Puter error.
    throw new Error(serverError.message || classifyError(error));
  }
};
