// The committed King James Version is the text source. The build fails
// unless all 1,189 chapters and 31,102 verses are present, the file matches
// its checksum, and no verse still carries a marginal note or stray space.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const raw = readFileSync(join(root, 'public/bible/kjv.json'));
const expectedHash = readFileSync(join(root, 'public/bible/kjv.sha256'), 'utf8').trim();
const hash = createHash('sha256').update(raw).digest('hex');
if (hash !== expectedHash) {
  throw new Error(`KJV checksum mismatch.\n expected ${expectedHash}\n actual   ${hash}`);
}

const chapters = JSON.parse(raw.toString('utf8'));
const books = JSON.parse(readFileSync(join(root, 'scripts/books.json'), 'utf8'));
if (chapters.length !== 1189) {
  throw new Error(`KJV chapter count is ${chapters.length}, expected 1189.`);
}

const MARGINAL = /:\s*(Heb\.|or,|Gr\.|Chald\.)|…:|\s:\s/;
const SPACE_BEFORE_PUNCT = /\s[,.;:!?]/;

const seen = new Map();
let verses = 0;
for (const chapter of chapters) {
  if (!chapter.book || !chapter.chapter || !Array.isArray(chapter.verses) || chapter.verses.length === 0) {
    throw new Error(`Incomplete chapter record for ${chapter.book} ${chapter.chapter}`);
  }
  seen.set(chapter.book, (seen.get(chapter.book) || 0) + 1);
  for (const verse of chapter.verses) {
    if (!verse.number || typeof verse.text !== 'string' || !verse.text.trim()) {
      throw new Error(`Empty verse in ${chapter.book} ${chapter.chapter}`);
    }
    if (MARGINAL.test(verse.text)) {
      throw new Error(`Marginal note in ${chapter.book} ${chapter.chapter}:${verse.number}: ${verse.text}`);
    }
    if (SPACE_BEFORE_PUNCT.test(verse.text)) {
      throw new Error(`Stray space before punctuation in ${chapter.book} ${chapter.chapter}:${verse.number}`);
    }
    verses += 1;
  }
}
if (verses !== 31102) {
  throw new Error(`KJV verse count is ${verses}, expected 31102.`);
}
if (seen.size !== 66) {
  throw new Error(`KJV book count is ${seen.size}, expected 66.`);
}
for (const book of books) {
  if (seen.get(book.name) !== book.chapters) {
    throw new Error(`${book.name} has ${seen.get(book.name) || 0} chapters, expected ${book.chapters}`);
  }
}

function verse(book, chapter, number) {
  const found = chapters.find((item) => item.book === book && item.chapter === String(chapter));
  return found.verses.find((item) => item.number === number).text;
}

const locks = {
  'Genesis 1:1': 'In the beginning God created the heaven and the earth.',
  'Exodus 6:2': 'And God spake unto Moses, and said unto him, I am the LORD:',
  '1 Samuel 3:7': 'Now Samuel did not yet know the LORD, neither was the word of the LORD yet revealed unto him.',
  'Psalms 9:1': 'I will praise thee, O LORD, with my whole heart; I will shew forth all thy marvellous works.',
  'Psalms 23:1': 'The LORD is my shepherd; I shall not want.',
  'John 3:16': 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life.',
  'Philippians 4:7': 'And the peace of God, which passeth all understanding, shall keep your hearts and minds through Christ Jesus.',
};
for (const [ref, text] of Object.entries(locks)) {
  const match = ref.match(/^(.*) (\d+):(\d+)$/);
  const actual = verse(match[1], match[2], Number(match[3]));
  if (actual !== text) throw new Error(`${ref} does not match the locked KJV text.`);
}

console.log(`[verify-kjv] 66 books, 1189 chapters, 31102 verses, checksum ${hash.slice(0, 12)}.`);
