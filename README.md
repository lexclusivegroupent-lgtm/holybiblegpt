# Holy Bible GPT

Holy Bible GPT is a Scripture-first Bible study app. The Bible text is the authority. The study aid is an assistant. It does not replace a pastor, a church, or reading the passage yourself.

The public site is [https://holybiblegpt.com](https://holybiblegpt.com).

## What is in this repo

- A React and Vite reader for the King James Version, the Berean Standard Bible, the World English Bible, and the American Standard Version. The King James Version is the default and is committed in `public/bible/kjv.json` (public domain, 1,189 chapters). The other versions are committed beside it. The build fails if a stored Bible file is incomplete or a stored quotation does not match the KJV. See `docs/BIBLE-VERSIONS.md`.
- The study aid answers from the Worker at `POST /api/ask` on Cloudflare Workers AI. Visitors do not need an account. The Worker retrieves lines from the selected version itself, ignores any scripture block sent by the browser, and replaces a quotation that does not match that stored text. The default is the KJV. See `docs/cloudflare-api.md`.
- Sign-in uses [Puter.js](https://js.puter.com/v2/) in the browser. There is no separate account system. A signed-in reader falls back to Puter's AI only when `/api/ask` is unavailable.
- Chapter pages, book indexes, the homepage, and the info and legal pages in the sitemap are prerendered with a title, a description, a canonical URL, and the page content in the initial HTML. Chapter pages include the King James text.
- The Cloudflare Worker serves the site, the ESV proxy, sync, the free-question counter, billing, reports, and daily verse push. Account data uses D1 once it is bound. Plus checkout stays off while `PLUS_CHECKOUT_ENABLED` is `false`. Push stays off until its secrets are set. See `docs/cloudflare-api.md`.
- The English Standard Version is not offered. Do not label King James text as ESV.

## Local setup

```bash
npm install
npm run dev
```

The dev server is Vite. Open the URL it prints.

## Build and tests

```bash
npm test
npm run build
```

`npm test` checks the King James file, the other stored versions, and every stored quotation. `npm run build` runs those checks, then Vite, then prerender. Prerender writes `dist/` pages and `public/sitemap.xml`.

## Environment

Do not commit secrets.

Billing variables are listed in `docs/billing.md`. The Worker reads `STRIPE_SECRET_KEY`, `STRIPE_PRICE_ID_MONTHLY`, `STRIPE_PRICE_ID_YEARLY`, `STRIPE_PRICE_ID` (monthly fallback), `STRIPE_WEBHOOK_SECRET`, `GIFT_URL` (public var), and `APP_URL`. Plus Checkout turns on Stripe Tax and keeps the prices tax-exclusive. Reading, search, and AI study are free. Plus is optional sync and backup.

`ESV_API_KEY` is a Cloudflare secret for the Worker proxy. Leave it unset until a Crossway license and the required copyright notice are in place.

Puter does not use a key in this repo.

Workers Logs and traces are on in `wrangler.jsonc`. Sentry stays off until `SENTRY_DSN` (Cloudflare secret) and `VITE_SENTRY_DSN` (build variable) are set. See `.env.example`. Do not put a DSN in `wrangler.jsonc`.

## Hosts

Canonical URLs have no trailing slash and use `https://holybiblegpt.com`. `*.vercel.app` hosts are sent there by `public/canonical-host.js`, which also marks `*.workers.dev` as `noindex`. Production is the Cloudflare Worker.

A trailing slash such as `/about/` is a 301 to `/about`. Unknown paths and invalid Bible book or chapter URLs are HTTP 404 with `noindex`. `html_handling: "drop-trailing-slash"` still maps `/about` to `about/index.html`.

## Android

The Google Play app is a Trusted Web Activity in `android/`. It opens `https://holybiblegpt.com`, so site deploys reach installed apps without a new store upload. Release signing, the Play upload-key reset, and the store checklist are in `docs/ANDROID-RELEASE.md`. There is no iOS project and no Gemini key.
