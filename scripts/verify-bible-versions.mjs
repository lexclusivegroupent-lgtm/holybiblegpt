// The committed BSB, WEB, and ASV files are text sources alongside the KJV.
// The build fails unless each file has 66 books, 1,189 chapters, the expected
// verse count, a matching checksum, no markup, and the locked spot-check verses.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const books = JSON.parse(readFileSync(join(root, 'scripts/books.json'), 'utf8'));

const VERSIONS = {
  BSB: {
    file: 'public/bible/bsb.json',
    hashFile: 'public/bible/bsb.sha256',
    verses: 31086,
    omitted: [
      'Matthew 17:21', 'Matthew 18:11', 'Matthew 23:14', 'Mark 7:16', 'Mark 9:44',
      'Mark 9:46', 'Mark 11:26', 'Mark 15:28', 'Luke 17:36', 'Luke 23:17',
      'John 5:4', 'Acts 8:37', 'Acts 15:34', 'Acts 24:7', 'Acts 28:29', 'Romans 16:24',
    ],
    extra: [],
    locks: {
      'Genesis 1:1': 'In the beginning God created the heavens and the earth.',
      'Psalms 23:1': 'A Psalm of David. The LORD is my shepherd; I shall not want.',
      'Proverbs 3:5': 'Trust in the LORD with all your heart, and lean not on your own understanding;',
      'Isaiah 40:31': 'But those who wait upon the LORD will renew their strength; they will mount up with wings like eagles; they will run and not grow weary, they will walk and not faint.',
      'Matthew 6:33': 'But seek first the kingdom of God and His righteousness, and all these things will be added unto you.',
      'John 1:1': 'In the beginning was the Word, and the Word was with God, and the Word was God.',
      'John 3:16': 'For God so loved the world that He gave His one and only Son, that everyone who believes in Him shall not perish but have eternal life.',
      'John 11:35': 'Jesus wept.',
      'Romans 8:28': 'And we know that God works all things together for the good of those who love Him, who are called according to His purpose.',
      'Philippians 4:13': 'I can do all things through Christ who gives me strength.',
      'Hebrews 11:1': 'Now faith is the assurance of what we hope for and the certainty of what we do not see.',
      'Revelation 21:4': '‘He will wipe away every tear from their eyes,’ and there will be no more death or mourning or crying or pain, for the former things have passed away.”',
    },
  },
  WEB: {
    file: 'public/bible/web.json',
    hashFile: 'public/bible/web.sha256',
    verses: 31098,
    omitted: ['Luke 17:36', 'Acts 8:37', 'Acts 15:34', 'Acts 24:7', 'Romans 16:25', 'Romans 16:26', 'Romans 16:27'],
    extra: ['Romans 14:24', 'Romans 14:25', 'Romans 14:26'],
    locks: {
      'Genesis 1:1': 'In the beginning, God created the heavens and the earth.',
      'Psalms 23:1': 'A Psalm by David. Yahweh is my shepherd; I shall lack nothing.',
      'Proverbs 3:5': 'Trust in Yahweh with all your heart, and don’t lean on your own understanding.',
      'Isaiah 40:31': 'but those who wait for Yahweh will renew their strength. They will mount up with wings like eagles. They will run, and not be weary. They will walk, and not faint.',
      'Matthew 6:33': 'But seek first God’s Kingdom and his righteousness; and all these things will be given to you as well.',
      'John 1:1': 'In the beginning was the Word, and the Word was with God, and the Word was God.',
      'John 3:16': 'For God so loved the world, that he gave his only born Son, that whoever believes in him should not perish, but have eternal life.',
      'John 11:35': 'Jesus wept.',
      'Romans 8:28': 'We know that all things work together for good for those who love God, for those who are called according to his purpose.',
      'Philippians 4:13': 'I can do all things through Christ who strengthens me.',
      'Hebrews 11:1': 'Now faith is assurance of things hoped for, proof of things not seen.',
      'Revelation 21:4': 'He will wipe away every tear from their eyes. Death will be no more; neither will there be mourning, nor crying, nor pain any more. The first things have passed away.”',
    },
  },
  ASV: {
    file: 'public/bible/asv.json',
    hashFile: 'public/bible/asv.sha256',
    verses: 31086,
    omitted: [
      'Matthew 17:21', 'Matthew 18:11', 'Matthew 23:14', 'Mark 7:16', 'Mark 9:44',
      'Mark 9:46', 'Mark 11:26', 'Mark 15:28', 'Luke 17:36', 'Luke 23:17',
      'John 5:4', 'Acts 8:37', 'Acts 15:34', 'Acts 24:7', 'Acts 28:29', 'Romans 16:24',
    ],
    extra: [],
    locks: {
      'Genesis 1:1': 'In the beginning God created the heavens and the earth.',
      'Psalms 23:1': 'A Psalm of David. Jehovah is my shepherd; I shall not want.',
      'Proverbs 3:5': 'Trust in Jehovah with all thy heart, And lean not upon thine own understanding:',
      'Isaiah 40:31': 'but they that wait for Jehovah shall renew their strength; they shall mount up with wings as eagles; they shall run, and not be weary; they shall walk, and not faint.',
      'Matthew 6:33': 'But seek ye first his kingdom, and his righteousness; and all these things shall be added unto you.',
      'John 1:1': 'In the beginning was the Word, and the Word was with God, and the Word was God.',
      'John 3:16': 'For God so loved the world, that he gave his only begotten Son, that whosoever believeth on him should not perish, but have eternal life.',
      'John 11:35': 'Jesus wept.',
      'Romans 8:28': 'And we know that to them that love God all things work together for good, [even] to them that are called according to [his] purpose.',
      'Philippians 4:13': 'I can do all things in him that strengtheneth me.',
      'Hebrews 11:1': 'Now faith is assurance of [things] hoped for, a conviction of things not seen.',
      'Revelation 21:4': 'and he shall wipe away every tear from their eyes; and death shall be no more; neither shall there be mourning, nor crying, nor pain, any more: the first things are passed away.',
    },
  },
};

const MARKUP = /<\/?[a-zA-Z][^>]*>|\\[a-zA-Z]+|[{}]/;
const FOOTNOTE = /(?:^|\s)(?:Footnote|See footnote|\[[a-z]\])(?:\s|$)/i;
const MAX_BYTES = 25 * 1024 * 1024;

function parseRef(ref) {
  const match = ref.match(/^(.*) (\d+):(\d+)$/);
  if (!match) throw new Error(`Unparsed reference ${ref}`);
  return { book: match[1], chapter: match[2], verse: Number(match[3]) };
}

function verifyVersion(id, spec) {
  const raw = readFileSync(join(root, spec.file));
  if (raw.length > MAX_BYTES) {
    throw new Error(`${id} is ${raw.length} bytes, over the 25 MiB Worker asset limit.`);
  }
  const expectedHash = readFileSync(join(root, spec.hashFile), 'utf8').trim();
  const hash = createHash('sha256').update(raw).digest('hex');
  if (hash !== expectedHash) {
    throw new Error(`${id} checksum mismatch.\n expected ${expectedHash}\n actual   ${hash}`);
  }

  const chapters = JSON.parse(raw.toString('utf8'));
  if (!Array.isArray(chapters) || chapters.length !== 1189) {
    throw new Error(`${id} chapter count is ${chapters.length}, expected 1189.`);
  }

  const seen = new Map();
  const index = new Map();
  let verses = 0;
  for (const chapter of chapters) {
    if (!chapter.book || !chapter.chapter || !Array.isArray(chapter.verses) || chapter.verses.length === 0) {
      throw new Error(`Incomplete ${id} chapter record for ${chapter.book} ${chapter.chapter}`);
    }
    seen.set(chapter.book, (seen.get(chapter.book) || 0) + 1);
    for (const verse of chapter.verses) {
      if (!verse.number || typeof verse.text !== 'string' || !verse.text.trim()) {
        throw new Error(`Empty ${id} verse in ${chapter.book} ${chapter.chapter}`);
      }
      if (MARKUP.test(verse.text) || FOOTNOTE.test(verse.text)) {
        throw new Error(`Markup or note in ${id} ${chapter.book} ${chapter.chapter}:${verse.number}: ${verse.text}`);
      }
      index.set(`${chapter.book}|${chapter.chapter}|${verse.number}`, verse.text);
      verses += 1;
    }
  }
  if (verses !== spec.verses) {
    throw new Error(`${id} verse count is ${verses}, expected ${spec.verses}.`);
  }
  if (seen.size !== 66) {
    throw new Error(`${id} book count is ${seen.size}, expected 66.`);
  }
  for (const book of books) {
    if (seen.get(book.name) !== book.chapters) {
      throw new Error(`${id} ${book.name} has ${seen.get(book.name) || 0} chapters, expected ${book.chapters}`);
    }
  }

  for (const ref of spec.omitted) {
    const parsed = parseRef(ref);
    if (index.has(`${parsed.book}|${parsed.chapter}|${parsed.verse}`)) {
      throw new Error(`${id} still stores omitted verse ${ref}`);
    }
  }
  for (const ref of spec.extra) {
    const parsed = parseRef(ref);
    if (!index.has(`${parsed.book}|${parsed.chapter}|${parsed.verse}`)) {
      throw new Error(`${id} is missing documented extra verse ${ref}`);
    }
  }

  if (Object.keys(spec.locks).length < 10) {
    throw new Error(`${id} needs at least 10 spot-check verses.`);
  }
  for (const [ref, text] of Object.entries(spec.locks)) {
    const parsed = parseRef(ref);
    const actual = index.get(`${parsed.book}|${parsed.chapter}|${parsed.verse}`);
    if (actual !== text) {
      throw new Error(`${id} ${ref} does not match the locked source text.\n source: ${text}\n stored: ${actual}`);
    }
  }

  console.log(`[verify-bible-versions] ${id}: 66 books, 1189 chapters, ${verses} verses, checksum ${hash.slice(0, 12)}.`);
}

for (const [id, spec] of Object.entries(VERSIONS)) verifyVersion(id, spec);
