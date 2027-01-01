# Account API on the Cloudflare Worker

holybiblegpt.com is the Worker `holybiblegpt`. Sync and the usage counter run in that Worker at the same paths the app already calls. The counter does not cap AI study.

| Path | Method | Auth |
| --- | --- | --- |
| `/api/ask` | POST | No auth, same-site only. Body `{ mode, translation, kidsMode, messages, readingContext }` (user and assistant turns only). The Worker retrieves text from the selected public-domain version (KJV by default), ignores a client `RETRIEVED SCRIPTURE` block, and returns Workers AI server-sent events after quotation repair. `429` with `Retry-After: 60` when rate limited. JSON `{ code, error }` on failure. |
| `/api/report` | POST | No auth, same-site only. Body `{ reason, note, answer, page }`. Stores the report in D1. |
| `/api/sync-pull` | GET | Puter bearer token. `userId` must be that account. Plus only (stored as `pro`). |
| `/api/sync-push` | POST | Same. Body `{ userId, data }`. Plus only. |
| `/api/get-status` | GET | Same. `{ status: "pro" \| "free" }`. |
| `/api/check-status` | GET | Same. `{ isPro: boolean }`. |
| `/api/get-usage` | GET | Same. `{ remaining: null }`. Analytics count only. |
| `/api/increment-usage` | POST | Same. Always `allowed: true` after auth. Never a question cap. |
| `/api/create-checkout-session` | GET | No auth. `{ checkout, portal, intervals }`. `checkout` stays false until Stripe and D1 are ready. `giftUrl` only when `GIFT_URL` is set. |
| `/api/create-checkout-session` | POST | Puter bearer token. Body `{ userId, interval }` with `interval` `month` or `year`. |
| `/api/journal/offer` | GET | No auth. `{ enabled, checkout }`. `checkout` stays false until the journal price, download secret, and private files exist. |
| `/api/journal/checkout` | POST | No Puter token. Opens a one-time Checkout Session when the offer is on. |
| `/api/journal/session` | GET | `session_id`. Verifies `payment_status` before any download link. |
| `/api/journal/file` | GET | Short-lived token. Streams a private journal file only after a paid session check. |
| `/api/create-portal-session` | POST | Puter bearer token. Opens the billing portal. |
| `/api/stripe-webhook` | POST | Stripe signature. No Puter token. Grants Plus for monthly and yearly subscriptions. |
| `/api/push-subscribe` | POST | Browser push subscription. No Puter token. |
| `/api/push-unsubscribe` | POST | `{ endpoint }`. |
| `/api/push-send-daily` | GET or POST | `Authorization: Bearer $CRON_SECRET`. |

A missing or wrong token is `401` JSON. A token for a different username is `403` JSON. The Worker does not follow redirects from Puter's whoami call.

## D1

Storage is D1 database `holybiblegpt`, binding `DB`, id `57f368b2-1ece-47f3-9838-896ddbd5eabe`. `migrations/0001_app_storage.sql` is already applied. It only creates `app_kv` and `kv_set_members` if they are missing. Deploy does not run it again.

KJV grounding reads `public/bible/kjv.json` from static assets. BSB, WEB, and ASV grounding reads the matching file in `public/bible/`. `migrations/0002_kjv_verses.sql` and `scripts/seed-kjv-d1.mjs` are optional. If `kjv_verses` is missing or empty, `/api/ask` still answers from the bundled JSON. `migrations/0003_ai_reports.sql` is optional because `/api/report` creates `ai_reports` on first use, and can fall back to `app_kv`.

## Billing secrets

`APP_URL` is a var in `wrangler.jsonc` (`https://holybiblegpt.com`), not a secret. Checkout stays off until `STRIPE_SECRET_KEY`, at least one price, and D1 are ready. Do not commit the values.

```bash
npx wrangler secret put STRIPE_SECRET_KEY
npx wrangler secret put STRIPE_PRICE_ID_MONTHLY
npx wrangler secret put STRIPE_PRICE_ID_YEARLY
npx wrangler secret put STRIPE_PRICE_ID
npx wrangler secret put STRIPE_WEBHOOK_SECRET
```

`STRIPE_PRICE_ID` is the monthly fallback when `STRIPE_PRICE_ID_MONTHLY` is unset. `GIFT_URL` is a public var in `wrangler.jsonc`, not a secret. Details are in `docs/billing.md`. The journal is separate. Its price, tax flag, download secret, and private files are in `docs/journal.md`.

Point the Stripe webhook at `https://holybiblegpt.com/api/stripe-webhook`. Subscribe it to `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, and `invoice.payment_failed`. Details are in `docs/billing.md`.

## Push secrets

Daily verse push stays off until both keys are set and they are the pair whose public half is already in `components/NotificationOptIn.tsx`. Do not generate a new pair unless that file is updated to match.

```bash
npx wrangler secret put VAPID_PUBLIC_KEY
npx wrangler secret put VAPID_PRIVATE_KEY
npx wrangler secret put CRON_SECRET
```

`VAPID_PUBLIC_KEY` must be:

```text
BHs3h3Uf6SZS0-lWBqR8N4exZYiTg9wO_omqKyVt7zApL9uW0qJy4K6itjh2O0b7-HlO2TJwuk6ealDFKJkq9rU
```

`CRON_SECRET` guards `GET` or `POST /api/push-send-daily` only. Generate a long random value. The Worker cron (`0 13 * * *`, 13:00 UTC) calls the scheduled handler directly and does not send that header. If the VAPID secrets are missing, the scheduled run logs and returns. It does not throw, so Cloudflare does not retry it into a second send.

A Workers Free plan allows 50 external subrequests and very little CPU per cron run. A large subscriber list needs a Workers Paid plan. The send stops counting a subscription as live when the push service responds `404` or `410`.

`wrangler secret put` publishes a new Worker version. Set secrets after the D1 binding is in the config you intend to deploy, or set them again after that deploy so the version that is live has both.

## Study helper (`/api/ask`)

- Model: `@cf/meta/llama-4-scout-17b-16e-instruct` on Workers AI, binding `AI`. The system prompt (`services/aiPrompt.ts`) is built in the Worker from the mode. Callers cannot send a system message.
- The Worker retrieves stored KJV lines before calling the model. A client-supplied `RETRIEVED SCRIPTURE` block is stripped. After the answer, mismatched quotations are replaced with the exact stored verse, labeled with the canonical reference and `(KJV)`. Invented references are removed.
- Rate limits: `AI_RATE_LIMITER` 6 questions a minute per IP, `AI_GLOBAL_RATE_LIMITER` 60 a minute site-wide (Workers rate limiting bindings, per location and approximate). A backup in-memory limit of 6 a minute per IP per Worker instance catches fast bursts the binding lets through. The `X-Ask-Limit` response header shows the result of each check.
- Cost: Workers AI includes 10,000 neurons a day. One answer is about 70 neurons, so roughly 140 answers a day. On the Workers Free plan, Workers AI returns an error after that until 00:00 UTC and the app says to try later. On Workers Paid, usage past the free amount is billed at $0.011 per 1,000 neurons.
- The question text is never logged. Logs keep the mode, turn count, and timing.
