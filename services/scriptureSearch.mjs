// Topic search may name a reference. The words shown as Scripture come from a
// stored chapter. Model-written verse text is never used. Book names and
// Psalm → Psalms come from the Scripture-grounding helper.

import { bookFromPrefix, canonicalBook } from "./bibleBooks.mjs";

export const MAX_SEARCH_VERSES = 5;
export const MAX_RANGE_SPAN = 8;

function expandVerseSpec(spec, maxSpan) {
  const numbers = [];
  for (const part of String(spec).split(",")) {
    const piece = part.trim();
    const range = piece.match(/^(\d+)\s*[\u2013\u2014-]\s*(\d+)$/);
    if (range) {
      let start = parseInt(range[1], 10);
      let end = parseInt(range[2], 10);
      if (start > end) [start, end] = [end, start];
      const capped = Math.min(end, start + maxSpan - 1);
      for (let n = start; n <= capped; n += 1) numbers.push(n);
      continue;
    }
    if (/^\d+$/.test(piece)) numbers.push(parseInt(piece, 10));
  }
  return numbers;
}

const VERSE_PATTERN = /\b(\d+)\s*[:.]\s*(\d+(?:\s*(?:[\u2013\u2014-]|,)\s*\d+)*)/g;

export function parseSearchMentions(aiText, maxSpan = MAX_RANGE_SPAN) {
  if (typeof aiText !== "string" || !aiText.trim()) return [];
  const mentions = [];
  for (const match of aiText.matchAll(VERSE_PATTERN)) {
    const chapter = parseInt(match[1], 10);
    if (!Number.isInteger(chapter) || chapter < 1) continue;
    const book = bookFromPrefix(aiText.slice(0, match.index));
    if (!book) continue;
    const verses = expandVerseSpec(match[2], maxSpan).filter((n) => Number.isInteger(n) && n > 0);
    if (!verses.length) continue;
    mentions.push({ book, chapter: String(chapter), verses });
  }
  return mentions;
}

export function indexChapters(chapters) {
  const index = new Map();
  if (!Array.isArray(chapters)) return index;
  for (const chapter of chapters) {
    if (!chapter || chapter.chapter == null || !Array.isArray(chapter.verses)) continue;
    const book = canonicalBook(String(chapter.book || ""));
    if (!book) continue;
    const chapterNumber = Number(chapter.chapter);
    const chapterKey = Number.isInteger(chapterNumber) && chapterNumber > 0
      ? String(chapterNumber)
      : String(chapter.chapter);
    index.set(`${book}|${chapterKey}`, chapter.verses);
  }
  return index;
}

export function chapterVerses(index, book, chapter) {
  if (!index || typeof index.has !== "function") return null;
  const key = `${book}|${String(chapter)}`;
  return index.has(key) ? index.get(key) : null;
}

export function verseFromChapter(verses, verseNumber) {
  if (!Array.isArray(verses) || verses.length === 0) return null;
  if (verses.some((verse) => verse && verse.isNotice)) return null;
  const wanted = Number(verseNumber);
  if (!Number.isInteger(wanted) || wanted < 1) return null;
  const found = verses.find((verse) => Number(verse?.number) === wanted);
  if (!found || found.isNotice || typeof found.text !== "string") return null;
  const text = found.text.trim();
  return text || null;
}

// A stored chapter is authoritative, including when the verse number is absent.
// The fetched chapter is used only when that chapter is not stored.
export function chooseVerseText(storedChapter, fetchedChapter, verseNumber) {
  if (Array.isArray(storedChapter)) return verseFromChapter(storedChapter, verseNumber);
  return verseFromChapter(fetchedChapter, verseNumber);
}

export function bundledBiblePath(translation) {
  if (translation === "KJV") return "/bible/kjv.json";
  if (translation === "WEB") return "/bible/web.json";
  return null;
}

export async function loadBundledIndex(translation, fetchImpl = globalThis.fetch) {
  const path = bundledBiblePath(translation);
  if (!path || typeof fetchImpl !== "function") return indexChapters([]);
  try {
    const res = await fetchImpl(path);
    const type = String(res?.headers?.get?.("content-type") || "");
    if (!res?.ok) return indexChapters([]);
    if (type && !type.includes("json")) return indexChapters([]);
    return indexChapters(await res.json());
  } catch {
    return indexChapters([]);
  }
}

function stripQuotedScripture(text) {
  return text.replace(/[“"][^“”"]{12,}[”"]/g, " ").replace(/\s+/g, " ").trim();
}

export function extractCommentary(aiText) {
  if (typeof aiText !== "string") return null;
  const parts = [];
  for (const line of aiText.split(/\r?\n/)) {
    const match = line.trim().match(/^(?:commentary|explanation)\s*:\s*(.*)$/i);
    if (!match) continue;
    const cleaned = stripQuotedScripture(match[1]);
    if (cleaned) parts.push(cleaned);
  }
  if (!parts.length) return null;
  const text = parts.join(" ").slice(0, 700).trim();
  return text || null;
}

export async function resolveTopicSearch(aiText, lookup, options = {}) {
  const limit = options.limit ?? MAX_SEARCH_VERSES;
  const mentions = parseSearchMentions(aiText, options.maxSpan ?? MAX_RANGE_SPAN);
  const verses = [];
  const seen = new Set();
  if (typeof lookup === "function") {
    for (const mention of mentions) {
      for (const number of mention.verses) {
        if (verses.length >= limit) break;
        const key = `${mention.book}|${mention.chapter}|${number}`;
        if (seen.has(key)) continue;
        seen.add(key);
        let text = null;
        try {
          text = await lookup(mention.book, mention.chapter, number);
        } catch {
          text = null;
        }
        if (typeof text !== "string" || !text.trim()) continue;
        verses.push({
          book: mention.book,
          chapter: mention.chapter,
          verse: String(number),
          text: text.trim(),
        });
      }
      if (verses.length >= limit) break;
    }
  }
  return {
    verses,
    commentary: extractCommentary(aiText),
  };
}
