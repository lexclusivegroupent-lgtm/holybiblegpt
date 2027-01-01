// In-memory KJV index used by the Worker and by tests. The bundled JSON is
// the source of truth. D1 is an optional cache and must never be required
// for a correct answer.

import { chapterVerseCount } from '../data/kjvMeta.mjs';
import { canonicalBook } from './bibleBooks.mjs';

export function createKjvStore(chapters) {
  const index = new Map();
  const verses = [];
  if (Array.isArray(chapters)) {
    for (const chapter of chapters) {
      if (!chapter || !Array.isArray(chapter.verses)) continue;
      const book = canonicalBook(String(chapter.book || ''));
      const chapterNumber = String(chapter.chapter);
      const list = chapter.verses
        .filter((verse) => verse && Number.isInteger(Number(verse.number)) && typeof verse.text === 'string')
        .map((verse) => ({ number: Number(verse.number), text: verse.text }));
      index.set(`${book}|${chapterNumber}`, list);
      for (const verse of list) {
        verses.push({ book, chapter: Number(chapterNumber), verse: verse.number, text: verse.text });
      }
    }
  }

  return {
    chapters: index,
    verses,
    verseCount: verses.length,
    chapterVerses(book, chapter) {
      return index.get(`${canonicalBook(book)}|${String(chapter)}`) || [];
    },
    verseCountFor(book, chapter) {
      const stored = index.get(`${canonicalBook(book)}|${String(chapter)}`);
      if (stored?.length) {
        return stored.reduce((max, verse) => Math.max(max, Number(verse.number) || 0), 0);
      }
      return chapterVerseCount(canonicalBook(book), chapter);
    },
    lookup(book, chapter, verse) {
      const found = this.chapterVerses(book, chapter).find((item) => item.number === Number(verse));
      return found ? found.text : null;
    },
    passage(book, chapter, start, end) {
      const from = Number(start);
      const to = Number(end ?? start);
      return this.chapterVerses(book, chapter)
        .filter((item) => item.number >= from && item.number <= to)
        .map((item) => item.text)
        .join(' ');
    },
  };
}

export function storeFromRows(rows) {
  const byChapter = new Map();
  for (const row of rows || []) {
    const book = canonicalBook(String(row.book || ''));
    const chapter = String(row.chapter);
    const key = `${book}|${chapter}`;
    if (!byChapter.has(key)) byChapter.set(key, { book, chapter, verses: [] });
    byChapter.get(key).verses.push({ number: Number(row.verse), text: String(row.text || '') });
  }
  return createKjvStore([...byChapter.values()]);
}
