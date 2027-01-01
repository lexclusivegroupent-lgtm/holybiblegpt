// Builds public/bible/{bsb,web,asv}.json in the same chapter-array shape as
// public/bible/kjv.json. Sources are public-domain primary texts:
//   BSB  https://bereanbible.com/bsb.txt
//   WEB  https://ebible.org/Scriptures/eng-web_vpl.zip  (66-book canon only)
//   ASV  https://ebible.org/Scriptures/eng-asv_vpl.zip
// Empty source verses (textual omissions) are left out of the JSON.
// Run: node scripts/build-bible-versions.mjs
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const books = JSON.parse(readFileSync(join(root, 'scripts/books.json'), 'utf8'));
const cacheDir = process.env.BIBLE_SOURCE_DIR || join(root, '.cache/bible-src');

const VPL_BOOK = {
  GEN: 'Genesis', EXO: 'Exodus', LEV: 'Leviticus', NUM: 'Numbers', DEU: 'Deuteronomy',
  JOS: 'Joshua', JDG: 'Judges', RUT: 'Ruth', '1SA': '1 Samuel', '2SA': '2 Samuel',
  '1KI': '1 Kings', '2KI': '2 Kings', '1CH': '1 Chronicles', '2CH': '2 Chronicles',
  EZR: 'Ezra', NEH: 'Nehemiah', EST: 'Esther', JOB: 'Job', PSA: 'Psalms',
  PRO: 'Proverbs', ECC: 'Ecclesiastes', SOL: 'Song of Solomon', ISA: 'Isaiah',
  JER: 'Jeremiah', LAM: 'Lamentations', EZE: 'Ezekiel', DAN: 'Daniel', HOS: 'Hosea',
  JOE: 'Joel', AMO: 'Amos', OBA: 'Obadiah', JON: 'Jonah', MIC: 'Micah', NAH: 'Nahum',
  HAB: 'Habakkuk', ZEP: 'Zephaniah', HAG: 'Haggai', ZEC: 'Zechariah', MAL: 'Malachi',
  MAT: 'Matthew', MAR: 'Mark', LUK: 'Luke', JOH: 'John', ACT: 'Acts', ROM: 'Romans',
  '1CO': '1 Corinthians', '2CO': '2 Corinthians', GAL: 'Galatians', EPH: 'Ephesians',
  PHI: 'Philippians', COL: 'Colossians', '1TH': '1 Thessalonians',
  '2TH': '2 Thessalonians', '1TI': '1 Timothy', '2TI': '2 Timothy', TIT: 'Titus',
  PHM: 'Philemon', HEB: 'Hebrews', JAM: 'James', '1PE': '1 Peter', '2PE': '2 Peter',
  '1JO': '1 John', '2JO': '2 John', '3JO': '3 John', JUD: 'Jude', REV: 'Revelation',
};

const SOURCES = {
  BSB: {
    url: 'https://bereanbible.com/bsb.txt',
    file: 'bsb.txt',
    parse: parseBsb,
  },
  WEB: {
    url: 'https://ebible.org/Scriptures/eng-web_vpl.zip',
    file: 'eng-web_vpl.zip',
    unzip: 'eng-web_vpl.txt',
    parse: (text) => parseVpl(text),
  },
  ASV: {
    url: 'https://ebible.org/Scriptures/eng-asv_vpl.zip',
    file: 'eng-asv_vpl.zip',
    unzip: 'eng-asv_vpl.txt',
    parse: (text) => parseVpl(text),
  },
};

export function cleanVerseText(text) {
  return String(text || '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

function parseBsb(raw) {
  const verses = [];
  const lines = raw.replace(/^\uFEFF/, '').split(/\r?\n/);
  for (const line of lines) {
    if (!line.includes('\t')) continue;
    const tab = line.indexOf('\t');
    const ref = line.slice(0, tab).trim();
    const text = cleanVerseText(line.slice(tab + 1));
    const match = ref.match(/^(.*) (\d+):(\d+)$/);
    if (!match) continue;
    let book = match[1];
    if (book === 'Psalm') book = 'Psalms';
    verses.push({ book, chapter: match[2], number: Number(match[3]), text });
  }
  return verses;
}

function parseVpl(raw) {
  const verses = [];
  for (const line of raw.replace(/^\uFEFF/, '').split(/\r?\n/)) {
    if (!line.trim()) continue;
    const parts = line.split(' ');
    const code = parts[0];
    const book = VPL_BOOK[code];
    if (!book) continue;
    const ref = parts[1] || '';
    const split = ref.split(':');
    if (split.length !== 2) throw new Error(`Bad VPL reference: ${line.slice(0, 40)}`);
    const text = cleanVerseText(parts.slice(2).join(' '));
    verses.push({ book, chapter: split[0], number: Number(split[1]), text });
  }
  return verses;
}

function assemble(rows) {
  const byChapter = new Map();
  const omitted = [];
  for (const row of rows) {
    const key = `${row.book}|${row.chapter}`;
    if (!byChapter.has(key)) byChapter.set(key, []);
    if (!row.number || !row.text) {
      omitted.push(`${row.book} ${row.chapter}:${row.number}`);
      continue;
    }
    byChapter.get(key).push({ number: row.number, text: row.text });
  }

  const chapters = [];
  for (const book of books) {
    for (let chapter = 1; chapter <= book.chapters; chapter += 1) {
      const verses = byChapter.get(`${book.name}|${chapter}`);
      if (!verses?.length) {
        throw new Error(`Missing ${book.name} ${chapter}`);
      }
      verses.sort((a, b) => a.number - b.number);
      chapters.push({ book: book.name, chapter: String(chapter), verses });
    }
  }
  return { chapters, omitted };
}

async function download(url, dest) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`);
  writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
}

async function loadSource(id) {
  const source = SOURCES[id];
  mkdirSync(cacheDir, { recursive: true });
  const archive = join(cacheDir, source.file);
  if (!existsSync(archive)) await download(source.url, archive);
  if (source.unzip) {
    execFileSync('unzip', ['-o', '-q', archive, '-d', cacheDir]);
    return readFileSync(join(cacheDir, source.unzip), 'utf8');
  }
  return readFileSync(archive, 'utf8');
}

function writeVersion(id, chapters) {
  const json = JSON.stringify(chapters);
  const hash = createHash('sha256').update(json).digest('hex');
  const slug = id.toLowerCase();
  mkdirSync(join(root, 'public/bible'), { recursive: true });
  writeFileSync(join(root, `public/bible/${slug}.json`), json);
  writeFileSync(join(root, `public/bible/${slug}.sha256`), `${hash}\n`);
  const verseCount = chapters.reduce((sum, chapter) => sum + chapter.verses.length, 0);
  return { hash, verseCount, bytes: Buffer.byteLength(json) };
}

async function run() {
  const summary = {};
  for (const id of Object.keys(SOURCES)) {
    const raw = await loadSource(id);
    const { chapters, omitted } = assemble(SOURCES[id].parse(raw));
    if (chapters.length !== 1189) {
      throw new Error(`${id} chapter count is ${chapters.length}`);
    }
    const written = writeVersion(id, chapters);
    summary[id] = { ...written, omitted };
    console.log(`[build-bible-versions] ${id}: ${chapters.length} chapters, ${written.verseCount} verses, ${written.bytes} bytes, sha256 ${written.hash}`);
    if (omitted.length) console.log(`  omitted empty verses: ${omitted.join(', ')}`);
  }
  writeFileSync(join(root, 'data/bibleVersionBuild.json'), `${JSON.stringify(summary, null, 2)}\n`);
}

const isDirect = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isDirect) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
