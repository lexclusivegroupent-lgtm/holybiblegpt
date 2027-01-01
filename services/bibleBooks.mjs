// Canonical 66-book names and the aliases a reader is likely to type.
// Psalm is stored as Psalms. Abbreviations may include a trailing period.

export const CANONICAL_BOOKS = [
  "Genesis", "Exodus", "Leviticus", "Numbers", "Deuteronomy", "Joshua", "Judges", "Ruth",
  "1 Samuel", "2 Samuel", "1 Kings", "2 Kings", "1 Chronicles", "2 Chronicles", "Ezra",
  "Nehemiah", "Esther", "Job", "Psalms", "Proverbs", "Ecclesiastes", "Song of Solomon",
  "Isaiah", "Jeremiah", "Lamentations", "Ezekiel", "Daniel", "Hosea", "Joel", "Amos",
  "Obadiah", "Jonah", "Micah", "Nahum", "Habakkuk", "Zephaniah", "Haggai", "Zechariah", "Malachi",
  "Matthew", "Mark", "Luke", "John", "Acts", "Romans",
  "1 Corinthians", "2 Corinthians", "Galatians", "Ephesians", "Philippians", "Colossians",
  "1 Thessalonians", "2 Thessalonians", "1 Timothy", "2 Timothy", "Titus", "Philemon",
  "Hebrews", "James", "1 Peter", "2 Peter", "1 John", "2 John", "3 John", "Jude", "Revelation",
];

// Kept for older callers that still list Psalm as a book name.
export const BOOK_NAMES = [...CANONICAL_BOOKS.slice(0, 19), "Psalm", ...CANONICAL_BOOKS.slice(19)];

const EXTRA_ALIASES = {
  gen: "Genesis", gn: "Genesis",
  ex: "Exodus", exod: "Exodus", exo: "Exodus",
  lev: "Leviticus", lv: "Leviticus",
  num: "Numbers", nm: "Numbers",
  deut: "Deuteronomy", dt: "Deuteronomy",
  josh: "Joshua", jos: "Joshua",
  judg: "Judges", jdg: "Judges",
  rth: "Ruth", ru: "Ruth",
  "1 sam": "1 Samuel", "1samuel": "1 Samuel",
  "2 sam": "2 Samuel", "2samuel": "2 Samuel",
  "1 kgs": "1 Kings", "1kings": "1 Kings",
  "2 kgs": "2 Kings", "2kings": "2 Kings",
  "1 chr": "1 Chronicles", "1 chron": "1 Chronicles", "1chronicles": "1 Chronicles",
  "2 chr": "2 Chronicles", "2 chron": "2 Chronicles", "2chronicles": "2 Chronicles",
  ezr: "Ezra",
  neh: "Nehemiah",
  esth: "Esther", est: "Esther",
  ps: "Psalms", psa: "Psalms", psm: "Psalms", pss: "Psalms", Psalm: "Psalms", psalm: "Psalms",
  prov: "Proverbs", prv: "Proverbs",
  eccl: "Ecclesiastes", ecc: "Ecclesiastes",
  song: "Song of Solomon", "song of songs": "Song of Solomon", "song of sol": "Song of Solomon",
  canticles: "Song of Solomon", cant: "Song of Solomon",
  isa: "Isaiah",
  jer: "Jeremiah",
  lam: "Lamentations",
  ezek: "Ezekiel", ezk: "Ezekiel",
  dan: "Daniel", dn: "Daniel",
  hos: "Hosea",
  joe: "Joel",
  obad: "Obadiah",
  jon: "Jonah", jnh: "Jonah",
  mic: "Micah",
  nah: "Nahum",
  hab: "Habakkuk",
  zeph: "Zephaniah", zep: "Zephaniah",
  hag: "Haggai",
  zech: "Zechariah", zec: "Zechariah",
  mal: "Malachi",
  matt: "Matthew", mt: "Matthew",
  mk: "Mark", mrk: "Mark",
  lk: "Luke", luk: "Luke",
  jn: "John", joh: "John", jhn: "John",
  act: "Acts", acts: "Acts",
  rom: "Romans",
  "1 cor": "1 Corinthians", "1corinthians": "1 Corinthians",
  "2 cor": "2 Corinthians", "2corinthians": "2 Corinthians",
  gal: "Galatians",
  eph: "Ephesians",
  phil: "Philippians", php: "Philippians",
  col: "Colossians",
  "1 thess": "1 Thessalonians", "1 thes": "1 Thessalonians", "1thessalonians": "1 Thessalonians",
  "2 thess": "2 Thessalonians", "2 thes": "2 Thessalonians", "2thessalonians": "2 Thessalonians",
  "1 tim": "1 Timothy", "1timothy": "1 Timothy",
  "2 tim": "2 Timothy", "2timothy": "2 Timothy",
  tit: "Titus",
  phlm: "Philemon", phm: "Philemon",
  heb: "Hebrews",
  jas: "James",
  "1 pet": "1 Peter", "1peter": "1 Peter",
  "2 pet": "2 Peter", "2peter": "2 Peter",
  "1 jn": "1 John", "1 john": "1 John", "1john": "1 John",
  "2 jn": "2 John", "2 john": "2 John", "2john": "2 John",
  "3 jn": "3 John", "3 john": "3 John", "3john": "3 John",
  jude: "Jude", jud: "Jude",
  rev: "Revelation", rv: "Revelation", revelations: "Revelation",
};

const NUMBER_PREFIXES = {
  "1": ["i", "1st", "first"],
  "2": ["ii", "2nd", "second"],
  "3": ["iii", "3rd", "third"],
};

export function normalizeAlias(value) {
  return String(value || "")
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function buildAliases() {
  const aliases = new Map();
  const add = (alias, canonical) => {
    const key = normalizeAlias(alias);
    if (!key || aliases.has(key)) return;
    aliases.set(key, canonical);
    const numbered = key.match(/^([123])\s+(.+)$/);
    if (!numbered) return;
    for (const prefix of NUMBER_PREFIXES[numbered[1]]) add(`${prefix} ${numbered[2]}`, canonical);
  };
  for (const name of CANONICAL_BOOKS) add(name, name);
  add("Psalm", "Psalms");
  for (const [alias, canonical] of Object.entries(EXTRA_ALIASES)) add(alias, canonical);
  return aliases;
}

export const BOOK_ALIASES = buildAliases();

export const BOOK_ORDER = new Map(CANONICAL_BOOKS.map((name, index) => [name, index]));

export function canonicalBook(name) {
  const cleaned = String(name || "").replace(/\s+/g, " ").trim();
  const key = normalizeAlias(cleaned);
  if (!key) return "";
  return BOOK_ALIASES.get(key) || cleaned;
}

export function aliasPattern() {
  return [...BOOK_ALIASES.keys()]
    .sort((a, b) => b.length - a.length)
    .map((alias) => alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"))
    .join("|");
}

export function bookFromPrefix(prefix) {
  const normalized = normalizeAlias(prefix);
  const aliases = [...BOOK_ALIASES.entries()].sort((a, b) => b[0].length - a[0].length);
  for (const [alias, canonical] of aliases) {
    if (!normalized.endsWith(alias)) continue;
    if (normalized.length === alias.length) return canonical;
    if (/[^a-z0-9]/.test(normalized[normalized.length - alias.length - 1])) return canonical;
  }
  return "";
}
