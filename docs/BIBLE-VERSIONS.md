# Bible versions

Holy Bible GPT offers four public-domain English translations. The King James Version stays the default in the reader, the study helper, share cards, and prerendered chapter pages.

Copyrighted translations such as NIV, ESV, NKJV, and NLT are not included.

Each added file uses the same JSON shape as `public/bible/kjv.json`: an array of `{ book, chapter, verses: [{ number, text }] }` covering the 66-book Protestant canon and 1,189 chapters. Empty source verses are omitted. `scripts/verify-bible-versions.mjs` checks checksums, book and chapter counts, documented omissions, markup, and twelve locked verses per version.

Cloudflare Workers static assets allow 25 MiB per file. Each version is one JSON file, all under 5 MiB, so no per-book split is required.

## King James Version (KJV)

- Default everywhere.
- File: `public/bible/kjv.json`
- Verses: 31,102
- Already documented with the KJV build in `scripts/build-kjv.mjs`.

## Berean Standard Bible (BSB)

- Source URL: https://bereanbible.com/bsb.txt
- Retrieved: 1 January 2027
- License: Public domain. The Berean Bible texts were dedicated to the public domain on 30 April 2023. Terms: https://berean.bible/terms.htm. The download header states: "This text of God's Word has been dedicated to the public domain."
- File: `public/bible/bsb.json`
- Verses: 31,086
- The source names the Psalms book `Psalm`. The stored file uses `Psalms` to match the rest of the app.
- Psalm superscriptions are part of verse 1, as in the source.
- These verses are absent in the source and are omitted: Matthew 17:21, Matthew 18:11, Matthew 23:14, Mark 7:16, Mark 9:44, Mark 9:46, Mark 11:26, Mark 15:28, Luke 17:36, Luke 23:17, John 5:4, Acts 8:37, Acts 15:34, Acts 24:7, Acts 28:29, Romans 16:24.

## World English Bible (WEB)

- Source URL: https://ebible.org/Scriptures/eng-web_vpl.zip (plain verse-per-line text `eng-web_vpl.txt`)
- Edition: World English Bible Classic, 2020 stable text, from eBible.org. This edition uses "Yahweh" for the divine name.
- Retrieved: 1 January 2027
- License: Public domain. The archive notice states: "The World English Bible is in the Public Domain. That means that it is not copyrighted. However, 'World English Bible' is a Trademark of eBible.org." Details: https://ebible.org/web/ and https://worldenglish.bible/
- File: `public/bible/web.json`
- Verses: 31,098
- The eBible archive includes deuterocanonical books. Only the 66-book canon is stored.
- Psalm superscriptions are part of verse 1, as in the source.
- These verses are absent in the source and are omitted: Luke 17:36, Acts 8:37, Acts 15:34, Acts 24:7. Romans 16:25 is present as an empty placeholder in the source and is omitted.
- The doxology that the KJV prints at Romans 16:25-27 is printed at Romans 14:24-26 in this WEB text. Those three verses are stored.

## American Standard Version 1901 (ASV)

- Source URL: https://ebible.org/Scriptures/eng-asv_vpl.zip (plain verse-per-line text `eng-asv_vpl.txt`)
- Retrieved: 1 January 2027
- License: Public domain. eBible.org lists the American Standard Version (1901) as public domain: https://ebible.org/asv/copyright.htm
- File: `public/bible/asv.json`
- Verses: 31,086
- Psalm superscriptions are part of verse 1, as in the source. The divine name is "Jehovah".
- Square brackets mark words supplied by the translators. They are part of the published ASV wording, not footnotes.
- These verses are absent in the source and are omitted: Matthew 17:21, Matthew 18:11, Matthew 23:14, Mark 7:16, Mark 9:44, Mark 9:46, Mark 11:26, Mark 15:28, Luke 17:36, Luke 23:17, John 5:4, Acts 8:37, Acts 15:34, Acts 24:7, Acts 28:29, Romans 16:24.

## Rebuild

```bash
node scripts/build-bible-versions.mjs
node scripts/verify-bible-versions.mjs
```

The build script downloads the sources above unless they are already in `.cache/bible-src`.
