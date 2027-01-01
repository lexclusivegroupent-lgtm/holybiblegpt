// Plans which public-domain verses to retrieve before the model answers,
// and writes the instruction that keeps a quotation separate from an explanation.
// Verse wording is never stored here. Callers fetch the text and pass it in.

import { chapterVerseCount } from "../data/kjvMeta.mjs";
import {
  BOOK_NAMES,
  BOOK_ORDER,
  CANONICAL_BOOKS,
  aliasPattern,
  canonicalBook,
} from "./bibleBooks.mjs";

export { BOOK_NAMES, canonicalBook };

export const CANNOT_ESTABLISH = "I cannot establish that from Scripture.";
export const CHAPTER_QUOTE_CAP = 25;

const BOOK_PATTERN = aliasPattern();

const REF_PATTERN = new RegExp(
  `\\b(${BOOK_PATTERN})\\.?\\s+(\\d+)(?::(\\d+))?(?:\\s*[\\u2013-]\\s*(\\d+))?`,
  "gi"
);

const TOPIC_PASSAGES = [
  { terms: ["fear", "afraid", "anxiety", "worry", "anxious"], refs: ["Isaiah 41:10", "Philippians 4:6", "Psalm 56:3"] },
  { match: "fasting", terms: ["fasting", "fasted", "fastings"], refs: ["Matthew 6:16-18", "Isaiah 58:6", "Matthew 17:21", "Joel 2:12"] },
  { terms: ["love"], refs: ["John 3:16", "1 John 4:19", "Romans 5:8"] },
  { terms: ["faith", "believe"], refs: ["Hebrews 11:1", "Ephesians 2:8", "Romans 10:9"] },
  { terms: ["pray", "prayer"], refs: ["Philippians 4:6", "Matthew 6:9", "1 Thessalonians 5:17"] },
  { terms: ["salvation", "saved", "gospel"], refs: ["Ephesians 2:8", "Romans 10:9", "John 3:16"] },
  { terms: ["forgive", "forgiveness"], refs: ["1 John 1:9", "Ephesians 4:32", "Matthew 6:14"] },
  { terms: ["hope"], refs: ["Romans 15:13", "Jeremiah 29:11", "Hebrews 6:19"] },
  { terms: ["grace"], refs: ["Ephesians 2:8", "Romans 5:8", "2 Corinthians 12:9"] },
  { terms: ["peace"], refs: ["John 14:27", "Philippians 4:7", "Isaiah 26:3"] },
  { terms: ["anger", "angry", "wrath"], refs: ["Ephesians 4:26", "James 1:19", "Proverbs 15:1"] },
  { terms: ["temptation", "tempted"], refs: ["1 Corinthians 10:13", "Matthew 26:41", "James 1:12"] },
  { terms: ["humility", "humble"], refs: ["Philippians 2:3", "James 4:6", "Micah 6:8"] },
  { terms: ["patience", "patient"], refs: ["Romans 12:12", "James 1:3", "Galatians 5:22"] },
  { terms: ["comfort", "comforted"], refs: ["2 Corinthians 1:3", "Psalm 23:4", "Matthew 5:4"] },
  { terms: ["wisdom", "wise"], refs: ["James 1:5", "Proverbs 9:10", "Proverbs 3:5"] },
  { terms: ["thanks", "thankful", "thanksgiving"], refs: ["1 Thessalonians 5:18", "Psalm 100:4"] },
  { terms: ["pride", "proud"], refs: ["Proverbs 16:18", "James 4:6"] },
  { terms: ["rest", "weary"], refs: ["Matthew 11:28", "Psalm 23:2"] },
  { terms: ["healing", "healed"], refs: ["James 5:14", "Psalm 103:3", "Isaiah 53:5"] },
  { terms: ["suffering", "trial", "trials", "tribulation"], refs: ["Romans 5:3", "James 1:2", "2 Corinthians 4:17"] },
  { terms: ["lonely", "alone"], refs: ["Deuteronomy 31:6", "Hebrews 13:5", "Psalm 23:4"] },
  { terms: ["doubt", "doubting", "unbelief"], refs: ["Mark 9:24", "James 1:6", "John 20:27"] },
  { terms: ["repent", "repentance"], refs: ["Acts 3:19", "Luke 13:3", "2 Peter 3:9"] },
  { terms: ["strength", "strong", "strengthen"], refs: ["Isaiah 40:31", "Isaiah 41:10", "Philippians 4:13", "Psalm 46:1"] },
  { terms: ["grief", "grieve", "mourning", "mourn"], refs: ["Psalm 34:18", "Matthew 5:4", "Revelation 21:4"] },
  { terms: ["marriage", "married", "husband", "wife"], refs: ["Genesis 2:24", "Ephesians 5:25", "Hebrews 13:4"] },
];

const WELL_KNOWN = new Set([
  "Isaiah 40:31", "Isaiah 41:10", "Philippians 4:13", "Psalm 46:1", "Joshua 1:9",
  "John 3:16", "Psalm 23:1", "Romans 8:28", "Jeremiah 29:11", "Proverbs 3:5",
  "Matthew 11:28", "Philippians 4:6", "Psalm 56:3", "Isaiah 26:3", "John 14:27",
]);

const MAX_TOPIC_REFS = 6;
const MAX_KEYWORD_VERSES = 5;
const MAX_RANGE_VERSES = 25;

const STOPWORDS = new Set([
  "about", "after", "again", "against", "almost", "along", "also", "always",
  "another", "answer", "anything", "around", "because", "before", "being",
  "bible", "chapter", "concern", "could", "doing", "during", "every",
  "everything", "explain", "feels", "feeling", "found", "going", "happen",
  "happening", "hello", "itself", "keep", "keeps", "keeping", "meaning",
  "means", "might", "nothing", "other", "passage", "passages", "please",
  "question", "really", "related", "saying", "scripture", "should",
  "something", "still", "thank", "thanks", "their", "there", "these",
  "thing", "things", "think", "those", "today", "tomorrow", "tonight",
  "under", "verse", "verses", "want", "wants", "where", "which", "while",
  "would", "your", "yourself", "give", "quote", "tell", "does", "say",
  "what", "when", "whom", "whose", "have", "has", "had", "how", "why",
  "who", "the", "and", "for", "with", "from", "this", "that", "you",
]);

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function termInText(term, text) {
  return new RegExp(`\\b${escapeRegExp(term)}\\b`, "i").test(text || "");
}

function stemHit(term, text) {
  if (termInText(term, text)) return true;
  if (term.length < 4) return false;
  const stem = term.replace(/(ing|ed|es|s)$/i, "");
  if (stem.length < 4) return false;
  return new RegExp(`\\b${escapeRegExp(stem)}[a-z]*\\b`, "i").test(text || "");
}

export function mentionsFasting(text) {
  const stripped = String(text || "").toLowerCase()
    .replace(/\b(?:hold|held|holding|stand|stood|standing|stedfast|steadfast)\s+fast(?:s|ed|ing)?\b/g, " ")
    .replace(/\bfasten(?:ed|ing|s)?\b/g, " ");
  return /\bfast(?:s|ed|ing|ings|est)?\b/.test(stripped);
}

function topicMatches(topic, lower) {
  if (topic.match === "fasting") return mentionsFasting(lower);
  return (topic.terms || []).some((term) => termInText(term, lower));
}

function uniqueItems(items, limit) {
  const found = [];
  const seen = new Set();
  for (const item of items) {
    if (!item) continue;
    const key = `${item.book} ${item.chapter}:${item.start}-${item.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(item);
    if (found.length >= limit) break;
  }
  return found;
}

export function isRefusalOrFallback(text) {
  const value = String(text || "").replace(/\s+/g, " ").trim();
  return value.includes(CANNOT_ESTABLISH);
}

export function extractSearchTerms(message) {
  const words = String(message || "").toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || [];
  const seen = new Set();
  const terms = [];
  for (const word of words) {
    if (word.length < 3 || STOPWORDS.has(word) || seen.has(word)) continue;
    seen.add(word);
    terms.push(word);
  }
  return terms;
}

const STUDY_CUE = /\b(?:bible|scripture|scriptures|kjv|verse|verses|passage|passages|god|lord|jesus|christ|gospel|psalm|psalms)\b/i;

function verseCount(book, chapter, lookupCount) {
  if (typeof lookupCount === "function") {
    const counted = lookupCount(book, chapter);
    if (Number.isInteger(counted) && counted > 0) return counted;
  }
  return chapterVerseCount(book, chapter);
}

export function keywordRetrieval(message, index, limit = MAX_KEYWORD_VERSES) {
  if (!STUDY_CUE.test(message || "")) return [];
  const terms = extractSearchTerms(message);
  if (!terms.length || !index || typeof index.entries !== "function") return [];

  const scored = [];
  for (const [key, verses] of index.entries()) {
    if (!key || !Array.isArray(verses)) continue;
    const split = String(key).split("|");
    const book = canonicalBook(split[0]) || split[0];
    const chapter = split[1];
    if (!book || !chapter) continue;
    for (const verse of verses) {
      if (!verse || verse.isNotice || typeof verse.text !== "string") continue;
      const number = Number(verse.number);
      if (!Number.isInteger(number) || number < 1) continue;
      const hits = terms.filter((term) => stemHit(term, verse.text));
      if (!hits.length) continue;
      const ref = `${book} ${chapter}:${number}`;
      const density = hits.length / Math.max(1, verse.text.split(/\s+/).length);
      scored.push({
        book,
        chapter: String(chapter),
        start: number,
        end: number,
        capped: false,
        score: hits.length * 10 + density + (WELL_KNOWN.has(ref) ? 8 : 0),
      });
    }
  }

  scored.sort((a, b) =>
    b.score - a.score
    || (BOOK_ORDER.get(a.book) ?? 99) - (BOOK_ORDER.get(b.book) ?? 99)
    || Number(a.chapter) - Number(b.chapter)
    || a.start - b.start
  );

  const picked = [];
  const seenVerse = new Set();
  const seenChapter = new Set();
  const take = (requireNewChapter) => {
    for (const item of scored) {
      if (picked.length >= limit) return;
      const verseKey = `${item.book}|${item.chapter}|${item.start}`;
      if (seenVerse.has(verseKey)) continue;
      const chapterKey = `${item.book}|${item.chapter}`;
      if (requireNewChapter && seenChapter.has(chapterKey)) continue;
      seenVerse.add(verseKey);
      seenChapter.add(chapterKey);
      picked.push(item);
    }
  };
  take(true);
  if (picked.length < limit) take(false);
  return picked.map(({ book, chapter, start, end, capped }) => ({ book, chapter, start, end, capped }));
}

export const KEYWORD_REASON = "The question contained words found in these stored verses. They are not an exhaustive list, and they are not a statement that Scripture says nothing else.";

function clampItem(book, chapter, start, requestedEnd, wholeChapter, lookupCount) {
  const length = verseCount(book, chapter, lookupCount);
  if (!length) return null;
  if (start < 1 || start > length) return null;
  let end = requestedEnd;
  if (wholeChapter) {
    start = 1;
    end = length;
  }
  if (end < start) end = start;
  if (end > length) end = length;
  const cap = wholeChapter ? CHAPTER_QUOTE_CAP : MAX_RANGE_VERSES;
  const cappedEnd = Math.min(end, start + cap - 1);
  const item = {
    book,
    chapter: String(chapter),
    start,
    end: cappedEnd,
    capped: cappedEnd < end || (wholeChapter && length > CHAPTER_QUOTE_CAP),
    chapterLength: length,
  };
  if (item.capped) {
    item.note = `Showing verses ${item.start}–${item.end} of ${length}. Open ${book} ${chapter} in the reader for the full chapter.`;
  }
  return item;
}

function parseOne(ref, lookupCount) {
  REF_PATTERN.lastIndex = 0;
  const match = REF_PATTERN.exec(String(ref || "").trim());
  if (!match) return null;
  return toItem(match, lookupCount);
}

function toItem(match, lookupCount) {
  const book = canonicalBook(match[1]);
  if (!CANONICAL_BOOKS.includes(book)) return null;
  const chapter = match[2];
  const wholeChapter = !match[3];
  const start = match[3] ? parseInt(match[3], 10) : 1;
  const requestedEnd = match[4] ? parseInt(match[4], 10) : (match[3] ? start : start);
  return clampItem(book, chapter, start, requestedEnd, wholeChapter, lookupCount);
}

export function parseReferences(message, lookupCount) {
  const found = [];
  const seen = new Set();
  REF_PATTERN.lastIndex = 0;
  for (const match of String(message || "").matchAll(REF_PATTERN)) {
    const item = toItem(match, lookupCount);
    if (!item) continue;
    const key = `${item.book} ${item.chapter}:${item.start}-${item.end}`;
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(item);
    if (found.length >= 4) break;
  }
  return found;
}

function matchTopic(message, lookupCount) {
  const lower = (message || "").toLowerCase();
  const items = [];
  for (const topic of TOPIC_PASSAGES) {
    if (!topicMatches(topic, lower)) continue;
    for (const ref of topic.refs) items.push(parseOne(ref, lookupCount));
  }
  const unique = uniqueItems(items, MAX_TOPIC_REFS);
  return unique.length ? unique : null;
}

export function parseReadingContext(readingContext, lookupCount) {
  if (!readingContext) return null;
  const match = readingContext.trim().match(/^((?:\d\s+)?[A-Za-z]+(?:\s+[A-Za-z]+)*)\s+(\d+)$/);
  if (!match) return null;
  const book = canonicalBook(match[1]);
  if (!book) return null;
  return clampItem(book, match[2], 1, 1, true, lookupCount);
}

export function planRetrieval(message, readingContext, lookupCount) {
  const direct = parseReferences(message || "", lookupCount);
  if (direct.length) {
    return {
      reason: "The reader named these references. Quote only the verses that were actually retrieved.",
      items: direct,
    };
  }
  const topic = matchTopic(message || "", lookupCount);
  if (topic?.length) {
    return {
      reason: "The question mentioned a topic, so these passages were retrieved. They are not an exhaustive list, and they are not a statement that Scripture says nothing else.",
      items: topic,
    };
  }
  const openChapter = parseReadingContext(readingContext, lookupCount);
  if (openChapter) {
    return {
      reason: "The reader has this chapter open. Only the verses below were retrieved. Do not quote any verse that is not in the list.",
      items: [openChapter],
    };
  }
  return {
    reason: "No passage text was retrieved.",
    items: [],
  };
}

export function translationGuidance(translation) {
  if (translation === "KJV") {
    return "The reader is using the King James Version. Quote the retrieved KJV text exactly. Do not modernize thee, thou, saith, or hath. Label every quotation (KJV).";
  }
  if (translation === "WEB") {
    return "The reader is using the World English Bible. Quote the retrieved WEB text exactly. Do not label it ESV or KJV. Label every quotation (WEB).";
  }
  if (translation === "BSB") {
    return "The reader is using the Berean Standard Bible. Quote the retrieved BSB text exactly. Do not label it ESV, KJV, or WEB. Label every quotation (BSB).";
  }
  if (translation === "ASV") {
    return "The reader is using the American Standard Version. Quote the retrieved ASV text exactly. Do not modernize thee, thou, or Jehovah. Label every quotation (ASV).";
  }
  return "The English Standard Version is not offered on this site. Do not quote ESV wording from memory, and do not label KJV, BSB, WEB, or ASV text as ESV.";
}

export function formatRetrievedBlock(translation, lines, reason, notes = []) {
  const guidance = translationGuidance(translation);
  if (!lines.length) {
    return [
      "RETRIEVED SCRIPTURE: none.",
      reason,
      guidance,
      `Do not invent a quotation. Say: ${CANNOT_ESTABLISH}`,
      "You may ask which passage to open. Keep your own words out of quotation marks, and do not present them as Scripture.",
    ].join("\n");
  }
  return [
    `RETRIEVED SCRIPTURE (${translation})`,
    reason,
    ...notes,
    guidance,
    "Put retrieved quotations only in a SCRIPTURE section, copied exactly and labeled with the reference and translation.",
    "Put your own words only in an EXPLANATION section, outside quotation marks.",
    "Do not present an explanation, a paraphrase, or one tradition's opinion as the words of the verse.",
    "Teach from these retrieved lines. Do not refuse merely because they do not repeat the reader's exact wording or personal experience.",
    `If the reader asks you to confirm a specific wording, fact, name, or source that these lines do not contain, say: ${CANNOT_ESTABLISH}`,
    "Do not invent Hebrew or Greek words, transliterations, Strong's numbers, definitions, or historical sources.",
    "",
    lines.join("\n\n"),
  ].join("\n");
}

export function stripClientScripture(content) {
  const text = String(content || "");
  const marker = text.search(/\n\s*RETRIEVED SCRIPTURE\b/i);
  if (marker >= 0) return text.slice(0, marker).trim();
  if (/^\s*RETRIEVED SCRIPTURE\b/i.test(text)) return "";
  return text.trim();
}

const ATTR_PATTERN = new RegExp(
  `^[ \\t]*[—–-]{1,2}[ \\t]*(${BOOK_PATTERN}|[1-3]?\\s*[A-Za-z][A-Za-z]+)\\.?[ \\t]+(\\d{1,3}):(\\d{1,3})(?:[ \\t]*[-–][ \\t]*(\\d{1,3}))?[ \\t]*(?:\\((KJV|WEB|ESV|BSB|ASV)\\))?[ \\t]*$`,
  "i"
);

const INLINE_ATTR = /[—–-]{1,2}\s*.+\s+\d{1,3}:\d{1,3}/;

const INLINE_QUOTE = new RegExp(
  `["“]([^"“”]{6,}?)["”][ \\t]*(?:\\r?\\n[ \\t]*)?[—–-]{1,2}[ \\t]*(${BOOK_PATTERN}|[1-3]?\\s*[A-Za-z][A-Za-z]+)\\.?[ \\t]+(\\d{1,3}):(\\d{1,3})(?:[ \\t]*[-–][ \\t]*(\\d{1,3}))?[ \\t]*\\((KJV|WEB|ESV|BSB|ASV)\\)`,
  "gi"
);

export function normalizeForQuoteCheck(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/'/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function quoteFromLines(lines) {
  return lines
    .map((line) => line.replace(/^["“]|["”]$/g, "").trim())
    .filter(Boolean)
    .join(" ");
}

export function findQuotations(answer) {
  const found = [];
  const text = String(answer || "");
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const attr = lines[i].match(ATTR_PATTERN);
    if (!attr) continue;
    const book = canonicalBook(attr[1]);
    if (!book) continue;
    const start = parseInt(attr[3], 10);
    const end = attr[4] ? Math.max(start, parseInt(attr[4], 10)) : start;
    const quoteLines = [];
    for (let j = i - 1; j >= 0; j -= 1) {
      const prev = lines[j].trim();
      if (!prev) {
        if (quoteLines.length) break;
        continue;
      }
      if (/^(SCRIPTURE|EXPLANATION|KEY SCRIPTURES?:?)$/i.test(prev)) break;
      if (ATTR_PATTERN.test(prev) || INLINE_ATTR.test(prev)) break;
      quoteLines.unshift(prev);
      if (quoteLines.length >= 12) break;
    }
    const quote = quoteFromLines(quoteLines);
    if (!quote) continue;
    found.push({
      quote,
      book,
      chapter: attr[2],
      start,
      end,
      label: attr[5] || "KJV",
      reference: `${book} ${attr[2]}:${attr[3]}${attr[4] ? `-${attr[4]}` : ""}`,
      lineStart: i - quoteLines.length,
      lineEnd: i,
    });
  }

  INLINE_QUOTE.lastIndex = 0;
  for (const match of text.matchAll(INLINE_QUOTE)) {
    const book = canonicalBook(match[2]);
    if (!book) continue;
    const start = parseInt(match[4], 10);
    const end = match[5] ? Math.max(start, parseInt(match[5], 10)) : start;
    const reference = `${book} ${match[3]}:${match[4]}${match[5] ? `-${match[5]}` : ""}`;
    if (found.some((item) => item.reference === reference && normalizeForQuoteCheck(item.quote) === normalizeForQuoteCheck(match[1]))) {
      continue;
    }
    found.push({
      quote: match[1],
      book,
      chapter: match[3],
      start,
      end,
      label: match[6],
      reference,
    });
  }
  return found;
}

function passageText(verses, start, end) {
  return (verses || [])
    .filter((verse) => verse.number >= start && verse.number <= end)
    .map((verse) => verse.text)
    .join(" ");
}

function quoteMatches(quote, passage) {
  const haystack = normalizeForQuoteCheck(passage);
  const raw = String(quote || "");
  const parts = raw.split(/\.{3}|…/).map(normalizeForQuoteCheck).filter(Boolean);
  if (!haystack || !parts.length) return false;
  if (/\.{3}|…/.test(raw)) {
    let cursor = 0;
    for (const part of parts) {
      const at = haystack.indexOf(part, cursor);
      if (at < 0) return false;
      cursor = at + part.length;
    }
    return true;
  }
  return parts[0] === haystack;
}

export async function checkQuotations(answer, lookup, translation = "KJV") {
  const quotes = findQuotations(answer);
  const verified = [];
  const unverified = [];
  for (const q of quotes) {
    let ok = false;
    if (q.label === translation) {
      let verses = [];
      try {
        verses = (await lookup(q.book, q.chapter)) || [];
      } catch {
        verses = [];
      }
      ok = quoteMatches(q.quote, passageText(verses, q.start, q.end));
    }
    (ok ? verified : unverified).push(q);
  }
  return { verified, unverified };
}

export function formatCanonicalQuote(book, chapter, start, end, verses, translation = "KJV") {
  const slice = (verses || []).filter((verse) => verse.number >= start && verse.number <= end);
  if (!slice.length) return "";
  const body = slice.map((verse) => `"${verse.text}"`).join("\n");
  const ref = start === end ? `${book} ${chapter}:${start}` : `${book} ${chapter}:${start}-${end}`;
  return `${body}\n— ${ref} (${translation})`;
}

export async function verifyAndFixQuotations(answer, lookup, translation = "KJV") {
  const quotes = findQuotations(answer);
  if (!quotes.length) {
    return { text: answer, replaced: 0, removed: 0 };
  }

  let next = String(answer || "");
  let replaced = 0;
  let removed = 0;
  const lines = next.split(/\r?\n/);
  const drop = new Set();
  const rewrite = new Map();

  for (const q of quotes) {
    let verses = [];
    try {
      verses = (await lookup(q.book, q.chapter)) || [];
    } catch {
      verses = [];
    }
    const length = verses.length || chapterVerseCount(q.book, q.chapter);
    const invalid = !q.book || !length || q.start < 1 || q.start > length;
    const end = Math.min(q.end, length || q.end);
    const passage = passageText(verses, q.start, end);
    const canonical = formatCanonicalQuote(q.book, q.chapter, q.start, end, verses, translation);

    if (invalid || !canonical) {
      removed += 1;
      if (Number.isInteger(q.lineStart) && Number.isInteger(q.lineEnd)) {
        for (let i = q.lineStart; i <= q.lineEnd; i += 1) drop.add(i);
      } else {
        next = next.replace(q.quote, CANNOT_ESTABLISH);
      }
      continue;
    }

    if (q.label === translation && quoteMatches(q.quote, passage) && q.book === canonicalBook(q.book)) {
      if (Number.isInteger(q.lineEnd)) {
        const ref = q.start === end ? `${q.book} ${q.chapter}:${q.start}` : `${q.book} ${q.chapter}:${q.start}-${end}`;
        rewrite.set(q.lineEnd, `— ${ref} (${translation})`);
      }
      continue;
    }

    replaced += 1;
    if (Number.isInteger(q.lineStart) && Number.isInteger(q.lineEnd)) {
      rewrite.set(q.lineStart, canonical);
      for (let i = q.lineStart + 1; i <= q.lineEnd; i += 1) drop.add(i);
    } else {
      next = next.replace(q.quote, passage);
    }
  }

  if (drop.size || rewrite.size) {
    next = lines
      .map((line, index) => {
        if (drop.has(index)) return null;
        if (rewrite.has(index)) return rewrite.get(index);
        return line;
      })
      .filter((line) => line !== null)
      .join("\n");
  }

  next = next.replace(/\[link_to_passage([^\]]*)\]/gi, (full, attrs) => {
    const bookMatch = attrs.match(/book="([^"]+)"/i);
    const chapterMatch = attrs.match(/chapter="([^"]+)"/i);
    const versesMatch = attrs.match(/verses="([^"]+)"/i);
    if (!bookMatch || !chapterMatch) return full;
    const book = canonicalBook(bookMatch[1]);
    if (!book) return "";
    const length = chapterVerseCount(book, chapterMatch[1]);
    let verses = versesMatch ? versesMatch[1] : "";
    const range = verses.match(/^(\d+)(?:-(\d+))?$/);
    if (range && length) {
      const start = Math.min(Math.max(1, parseInt(range[1], 10)), length);
      const end = Math.min(Math.max(start, parseInt(range[2] || range[1], 10)), length);
      verses = start === end ? String(start) : `${start}-${end}`;
    }
    return `[link_to_passage book="${book}" chapter="${chapterMatch[1]}" verses="${verses}"]`;
  });

  if (removed) {
    next = `${next.trim()}\n\n${CANNOT_ESTABLISH}`;
  }
  return { text: next, replaced, removed };
}

export function quotationNote(count, translation = "KJV") {
  const names = {
    KJV: "King James",
    WEB: "World English Bible",
    BSB: "Berean Standard Bible",
    ASV: "American Standard Version",
  };
  const name = names[translation] || "King James";
  const which = count === 1 ? "One quotation above does" : `${count} quotations above do`;
  return `\n\nQUOTATION CHECK\n${which} not match the stored ${name} text word for word. Open the passage in the reader and read it there. Scripture is the final authority.`;
}

export function capNotes(items) {
  return (items || []).filter((item) => item?.note).map((item) => item.note);
}
