import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  DEFAULT_TRANSLATION,
  READER_TRANSLATIONS,
  bundledBiblePath,
  isReaderTranslation,
  usableTranslation,
} from './bibleVersions.mjs';
import { createKjvStore } from './kjvStore.mjs';
import { verifyAndFixQuotations } from './scriptureGrounding.mjs';

test('KJV stays the default and only public-domain versions are offered', () => {
  assert.equal(DEFAULT_TRANSLATION, 'KJV');
  assert.deepEqual(READER_TRANSLATIONS, ['KJV', 'BSB', 'WEB', 'ASV']);
  assert.equal(isReaderTranslation('NIV'), false);
  assert.equal(isReaderTranslation('ESV'), false);
  assert.equal(usableTranslation('ESV'), 'KJV');
  assert.equal(usableTranslation('BSB'), 'BSB');
  assert.equal(bundledBiblePath('KJV'), '/bible/kjv.json');
  assert.equal(bundledBiblePath('BSB'), '/bible/bsb.json');
  assert.equal(bundledBiblePath('WEB'), '/bible/web.json');
  assert.equal(bundledBiblePath('ASV'), '/bible/asv.json');
  assert.equal(bundledBiblePath('ESV'), null);
});

test('each added version file is present and under the Worker asset limit', () => {
  for (const id of ['BSB', 'WEB', 'ASV']) {
    const path = bundledBiblePath(id).replace(/^\//, 'public/');
    const raw = readFileSync(new URL(`../${path}`, import.meta.url));
    assert.ok(raw.length < 25 * 1024 * 1024, id);
    const chapters = JSON.parse(raw.toString('utf8'));
    assert.equal(chapters.length, 1189, id);
    assert.equal(chapters[0].book, 'Genesis');
    assert.equal(chapters[0].verses[0].number, 1);
  }
});

test('quotation repair uses the selected version, not the KJV', async () => {
  const chapters = JSON.parse(readFileSync(new URL('../public/bible/bsb.json', import.meta.url), 'utf8'));
  const store = createKjvStore(chapters);
  const lookup = async (book, chapter) => store.chapterVerses(book, chapter);
  const wrong = '"For God so loved the world, that he gave his only begotten Son, that whosoever believeth in him should not perish, but have everlasting life."\n— John 3:16 (BSB)';
  const fixed = await verifyAndFixQuotations(wrong, lookup, 'BSB');
  assert.match(fixed.text, /one and only Son/);
  assert.match(fixed.text, /John 3:16 \(BSB\)/);
  assert.doesNotMatch(fixed.text, /only begotten Son/);
});

test('the service worker still precaches only the KJV file', () => {
  const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.match(source, /\/bible\/kjv\.json/);
  assert.doesNotMatch(source, /\/bible\/bsb\.json/);
  assert.doesNotMatch(source, /\/bible\/web\.json/);
  assert.doesNotMatch(source, /\/bible\/asv\.json/);
});
