// Loads a committed public-domain Bible file and extends an open sentence.
// Verse wording is never requested from a model or from the network.

import { buildScripture, completeThought, parseVerseRef, passageFilename } from './completeThought.mjs';
import { bundledBiblePath, usableTranslation } from '../bibleVersions.mjs';

type Scripture = ReturnType<typeof buildScripture>;

const scripturePromises = new Map<string, Promise<Scripture>>();

export function loadStoredBible(translation = 'KJV', fetchImpl: typeof fetch = fetch): Promise<Scripture> {
  const usable = usableTranslation(translation);
  const path = bundledBiblePath(usable) || '/bible/kjv.json';
  let pending = scripturePromises.get(usable);
  if (!pending) {
    pending = fetchImpl(path)
      .then((response) => {
        if (!response.ok) throw new Error(`Stored ${usable} file missing`);
        return response.json();
      })
      .then((chapters) => buildScripture(chapters))
      .catch((error) => {
        scripturePromises.delete(usable);
        throw error;
      });
    scripturePromises.set(usable, pending);
  }
  return pending;
}

export function loadStoredKjv(fetchImpl: typeof fetch = fetch): Promise<Scripture> {
  return loadStoredBible('KJV', fetchImpl);
}

export async function resolvePassage(
  book: string,
  chapter: string | number,
  verse: number,
  translation = 'KJV',
) {
  const scripture = await loadStoredBible(translation);
  return completeThought(scripture, book, chapter, verse);
}

export async function resolveKjvPassage(book: string, chapter: string | number, verse: number) {
  return resolvePassage(book, chapter, verse, 'KJV');
}

export async function resolvePassageFromRef(ref: string, translation = 'KJV') {
  const parsed = parseVerseRef(ref);
  if (!parsed) return null;
  return resolvePassage(parsed.book, parsed.chapter, parsed.verse, translation);
}

export async function resolveKjvPassageFromRef(ref: string) {
  return resolvePassageFromRef(ref, 'KJV');
}

export { passageFilename };
