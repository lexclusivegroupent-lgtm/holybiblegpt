// Public-domain Bible versions offered in the reader. KJV stays the default.
// ESV is listed on the Translation enum but is not offered.

export const DEFAULT_TRANSLATION = 'KJV';

export const READER_TRANSLATIONS = ['KJV', 'BSB', 'WEB', 'ASV'];

export const TRANSLATION_INFO = {
  KJV: {
    id: 'KJV',
    name: 'King James Version',
    path: '/bible/kjv.json',
    file: 'public/bible/kjv.json',
    hashFile: 'public/bible/kjv.sha256',
  },
  BSB: {
    id: 'BSB',
    name: 'Berean Standard Bible',
    path: '/bible/bsb.json',
    file: 'public/bible/bsb.json',
    hashFile: 'public/bible/bsb.sha256',
  },
  WEB: {
    id: 'WEB',
    name: 'World English Bible',
    path: '/bible/web.json',
    file: 'public/bible/web.json',
    hashFile: 'public/bible/web.sha256',
  },
  ASV: {
    id: 'ASV',
    name: 'American Standard Version',
    path: '/bible/asv.json',
    file: 'public/bible/asv.json',
    hashFile: 'public/bible/asv.sha256',
  },
};

export function isReaderTranslation(value) {
  return READER_TRANSLATIONS.includes(value);
}

export function bundledBiblePath(translation) {
  return TRANSLATION_INFO[translation]?.path ?? null;
}

export function translationName(translation) {
  return TRANSLATION_INFO[translation]?.name ?? 'King James Version';
}

export function usableTranslation(translation) {
  return isReaderTranslation(translation) ? translation : DEFAULT_TRANSLATION;
}
