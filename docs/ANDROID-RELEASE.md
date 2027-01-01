# Holy Bible GPT Android release

This runbook rebuilds and publishes the Play app `com.christiansdeck.holybiblegpt`. The original Android Studio project and upload key were lost. Version 1.4 is already on Google Play under **Siteora Apps**. This rebuild is a Trusted Web Activity (TWA) that opens `https://holybiblegpt.com`, so later website deploys stay in sync automatically.

Do not upload, merge, or change DNS or Cloudflare from this document alone. The site owner performs Play Console steps.

## Why a Trusted Web Activity

The website is already an installable PWA. A TWA (the same approach Bubblewrap generates) shows that site fullscreen in Chrome, with the site's icons, theme, and service worker. Content stays current after each Cloudflare deploy.

A bundled Capacitor or WebView app would freeze a copy of the frontend and need a new AAB for every site change. That is a worse match for "stay in sync automatically."

The Play package name stays `com.christiansdeck.holybiblegpt` so existing installs can update. `versionCode` is **100**, above any plausible 1.x code. `versionName` is **2.0**. Confirm the highest `versionCode` in Play Console (**Test and release > App bundle explorer**) before upload. If any track already used 100 or higher, raise `versionCode` in `android/app/build.gradle` first.

Play currently requires new uploads to target **Android 16 (API 36)** or higher (rule in force since 31 August 2026). This project uses `compileSdk` 36, `targetSdk` 36, and `minSdk` 24.

## What you need

- Play Console access for **Siteora Apps**, app **Holy Bible GPT**
- JDK 17 or 21, Android SDK platform 36, and this repo
- A new upload keystore stored outside Git
- After the first signed upload: the **Play app-signing** SHA-256, written into `public/.well-known/assetlinks.json` and deployed with the website

Fullscreen TWA verification needs `https://holybiblegpt.com/.well-known/assetlinks.json` to serve that fingerprint as JSON. Until the site is deployed with this file, Chrome opens the site as a Custom Tab.

## 1. Generate a new upload key

Play App Signing is almost certainly on for an app published in 2025. If it is on, a lost upload key can be reset. If it is off, a lost app-signing key cannot update the existing listing. Check **Test and release > App integrity > App signing** before generating anything.

On a trusted machine, not in this repository:

```bash
keytool -genkeypair -v \
  -keystore holybiblegpt-upload.jks \
  -alias holybiblegpt-upload \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000
```

Store the `.jks`, alias, and passwords in a password manager. Do not commit them. `.gitignore` already excludes `*.jks`, `*.keystore`, `android/keystore.properties`, and `android/local.properties`.

Export the upload certificate for Google's reset form:

```bash
keytool -export -rfc \
  -keystore holybiblegpt-upload.jks \
  -alias holybiblegpt-upload \
  -file holybiblegpt-upload.pem
```

`holybiblegpt-upload.pem` is a public certificate. It is still not needed in Git.

## 2. Request an upload-key reset

In Play Console, open Holy Bible GPT, then:

1. **Test and release**
2. **App integrity**
3. **App signing**
4. **Request upload key reset**

Upload `holybiblegpt-upload.pem`. Wait until Play accepts the new upload key. Until that reset completes, a bundle signed with the new key will be rejected.

## 3. Put the Play app-signing SHA-256 in assetlinks.json

Digital Asset Links must list the certificate **Google uses to sign the installed app**, not only the upload key.

In Play Console: **Test and release > App integrity > App signing**. Copy **App signing key certificate** SHA-256. It looks like `AB:CD:...` with 32 hex bytes.

Optional but useful for local testing: also add the upload-certificate SHA-256 from:

```bash
keytool -list -v -keystore holybiblegpt-upload.jks -alias holybiblegpt-upload
```

`public/.well-known/assetlinks.json` lists the Play app-signing SHA-256 confirmed in Play Console. Do not replace it with the upload-key fingerprint. After the 2027-01-03 upload-key reset, local signed builds can add the upload certificate as a second fingerprint if you need Digital Asset Links to match a locally signed APK.

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "com.christiansdeck.holybiblegpt",
      "sha256_cert_fingerprints": [
        "A7:55:5C:F1:18:42:00:3A:5E:24:34:50:DB:A3:41:9B:38:B2:61:2A:E4:91:CF:EE:2E:16:1A:63:19:23:D6:2C"
      ]
    }
  }
]
```

Deploy the website so this URL returns JSON, HTTP 200, with no redirect:

`https://holybiblegpt.com/.well-known/assetlinks.json`

Verify:

`https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://holybiblegpt.com&relation=delegate_permission/common.handle_all_urls`

Until that file is live with the real fingerprint, Chrome opens the site as a Custom Tab (browser bar visible) instead of a fullscreen TWA.

The PWA requirements are already in the site: `public/manifest.json` has a 512×512 maskable icon, and `public/sw.js` is the service worker.

## 4. Build and sign the AAB

From the repo root:

```bash
cd android
./gradlew assembleDebug bundleRelease
```

Outputs:

- Debug APK for a phone or emulator: `android/app/build/outputs/apk/debug/app-debug.apk`
- Release AAB: `android/app/build/outputs/bundle/release/app-release.aab`

`bundleRelease` is **unsigned** unless signing material is present. That is intentional so CI can build without secrets.

Sign locally with environment variables:

```bash
export ANDROID_KEYSTORE_PATH="$HOME/keys/holybiblegpt-upload.jks"
export ANDROID_KEYSTORE_ALIAS="holybiblegpt-upload"
export ANDROID_KEYSTORE_PASSWORD="..."   # from the password manager
export ANDROID_KEY_PASSWORD="..."
cd android
./gradlew bundleRelease
```

Or copy `android/keystore.properties.example` to `android/keystore.properties` (gitignored) and fill in the same four values.

Confirm the AAB is signed with the upload key:

```bash
jarsigner -verify -verbose -certs android/app/build/outputs/bundle/release/app-release.aab
```

The certificate SHA-256 must match the upload key Play accepted, not a debug key.

Install the debug APK for a first look:

```bash
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
```

The debug build is signed with the debug key, so Digital Asset Links will not match the Play fingerprint. Use it to check launch, icons, splash, deep links, and the offline screen. Use an internal-testing install from Play to check fullscreen TWA verification.

## 5. Internal testing, then production

1. Play Console > **Test and release > Testing > Internal testing**
2. Create a release and upload the **signed** AAB
3. Add release notes, for example: "Rebuilt as the Holy Bible GPT website app. Reading, search, and study now match holybiblegpt.com."
4. Add testers and install from the internal-testing link
5. On a real phone, check:
   - Cold start splash and icon
   - Fullscreen (no browser bar) after asset links are live
   - Deep link: `adb shell am start -a android.intent.action.VIEW -d "https://holybiblegpt.com/bible/john/3"`
   - Read a chapter, search, ask a question, open Settings and Privacy
   - Airplane mode: cached pages if the site was opened online; otherwise the offline screen
   - Report form (see AI reporting below)
6. Fix listing issues, then promote to production, preferably a staged rollout
7. Submit under **Publishing overview**

The debug APK and unsigned AAB from CI are build artifacts only. Play needs the signed AAB.

## 6. Data safety form

The current Play listing says no data is collected. That does not match the website the TWA loads. Fill the form from the code, not from the old listing. Recheck after any paywall or auth change.

Privacy policy URL for the listing should be `https://holybiblegpt.com/privacy` once that page matches production. The older Google Sites policy is out of date.

Answer **Yes, this app collects data**. Data is processed off the device. Collection is not optional for core study questions, because asking the study aid sends the question to the server.

| Play category | What the site actually does | Collected? | Shared? | Purpose |
| --- | --- | --- | --- | --- |
| Name / email | Puter sign-in can expose a Puter username and, if Puter returns it, an email. There is no first-party account database. | Yes, if the user signs in | Yes, Puter | Account management |
| User IDs | Puter username is the id for Plus status, sync, and usage counters in Cloudflare D1 (`user:<username>:…`). | Yes, if signed in | No sale; stored on Cloudflare | App functionality |
| Other user-generated content | Notes, prayers, highlights, bookmarks, settings, and chat can sync to D1 for Plus. A prayer can reveal religious belief. Local copies also stay in the browser. | Yes, if the user saves or syncs | Cloudflare D1; Puter if signed in | App functionality |
| Messages / other in-app messages | Study questions and recent chat turns go to `POST /api/ask` (Cloudflare Workers AI). If that request throws and the reader is signed in to Puter, the browser may send the same text to Puter (`gpt-4o-mini`). Topic search in `SearchView` can also call Puter. | Yes | Yes, Cloudflare and sometimes Puter | App functionality |
| Purchase history | Plus Checkout stores a Stripe customer id and `pro` / `free` status. Card numbers stay on Stripe. A public donate link exists. Journal Checkout is in the code and was off on 1 Jan 2027. | Yes, if the user buys Plus | Yes, Stripe | App functionality, payments |
| Device or other IDs | Daily-verse opt-in stores a Web Push subscription in D1. | Yes, if the user opts in | Push service used by the browser | App functionality, notifications |
| Approximate location | Not requested. `Permissions-Policy` disables geolocation. | No | No | |
| Web browsing history | The TWA opens holybiblegpt.com URLs in Chrome. Android Browser Helper shares those URLs with the browser. Cloudflare Web Analytics records cookieless page views. | Page views: yes | Cloudflare; the device browser | Analytics, app functionality |
| App interactions | `/api/get-usage` and `/api/increment-usage` count signed-in study use. They do not cap questions. | Yes, if signed in | Cloudflare | Analytics |
| Crash logs | Sentry stays off until `SENTRY_DSN` / `VITE_SENTRY_DSN` are set. | Only if Sentry is enabled | Sentry, if enabled | Analytics |
| Files and docs | Optional journal download after Stripe payment. | Only if that offer is on and purchased | Stripe; Cloudflare KV for the files | App functionality |

Also declare:

- Data is encrypted in transit (HTTPS)
- Users can request deletion by email (`thechristiansdeck@gmail.com`). In-app deletion currently clears **this browser only**. Play requires account deletion in the app and on the web if the app lets users create an account. Puter sign-in counts. Add a real server-side delete before relying on the listing.
- Data is not sold
- Data is not used for advertising

Rate limiting uses the client IP on Cloudflare. That is infrastructure processing. Mention it in the privacy policy if it is not already covered.

bible-api.com receives the book and chapter when a passage is not already on the site. That is a third-party request for Scripture text, not an account identifier.

## 7. Screenshots and listing graphics

Replace the current promotional graphics. They are not captures of the live site, and one shows garbled verse text.

Phone screenshots (required):

- 2 to 8 images; **at least 4** at 1080 px or larger if you want Play featuring
- Portrait **1080×1920** (9:16) is the safe default
- JPEG or 24-bit PNG, no alpha, each side 320–3840 px, max 8 MB
- Capture the real app, not mockups with fake verses

Capture these pages on a phone-sized viewport after the TWA is installed from internal testing:

1. Home / start (`https://holybiblegpt.com/`)
2. Bible reader, for example John 3 (`/bible/john/3`)
3. Ask / study (`/study`)
4. Search (`/search`)
5. Prayer journal (`/prayer`)
6. Settings or Kids Mode, if you want a sixth

Also prepare:

- High-res icon: 512×512 PNG, 32-bit with alpha, from `public/icons/android-chrome-512x512.png` (under 1024 KB)
- Feature graphic: **1024×500**, JPEG or 24-bit PNG, no alpha

Update the short description (80 characters) and full description so they match the live site. Remove any Prayer Wall claim unless that feature exists. Say the study aid can be wrong and does not replace a pastor or church. Point the privacy policy at the site policy.

The current listing is Everyone and the site has Kids Mode. Recheck the target-audience questionnaire. The privacy page says the site is not directed at children under 13.

## 8. AI-generated content reporting

Play requires apps that generate content with AI to:

- Prevent restricted content
- Give users an **in-app** way to report offensive AI content without leaving the app
- Use those reports to improve filtering

See [AI-Generated Content](https://support.google.com/googleplay/android-developer/answer/13985936).

The website already has `components/ReportForm.tsx`, opened from chat and settings. Submitting it currently writes to the browser console and still shows "Report Received." That does **not** meet the Play requirement. Before production:

- Store each report on the server or send it to a monitored inbox
- Attach the reported answer
- Offer report on each AI answer, not only a general form
- Keep a human review path

The TWA will show whatever the website does. Fix reporting on the site before the Play update.

## 9. Other listing items to finish before production

- Target API 36 is already set in this project
- Privacy policy URL and Data safety must match the site
- Account deletion, as above
- The study aid disclaimer should stay visible
- Do not promise that answers are always correct
- KJV and WEB are public domain; do not label that text as ESV

The app is free. No Play Billing is included.

## 10. Adding Play Billing later

Do this only when Android should sell Plus. Google Play requires Play Billing for digital subscriptions sold inside a Play-distributed app, including a TWA that shows a purchase button.

1. Link a Google payments merchant profile in Play Console
2. Create monthly and yearly subscriptions that match the website Plus prices, or document any difference
3. Enable billing in the TWA:
   - Add `com.google.androidbrowserhelper:billing` (Bubblewrap's Play Billing module)
   - Keep `DelegationService` (already in this project)
   - Declare the Play Billing permission if the billing library requires it
4. On the website, use the Digital Goods API and Payment Request API when the page is running inside the Android app. Detect the app with the `android-app://com.christiansdeck.holybiblegpt` referrer or a persisted `?app=android` flag
5. Hide Stripe Checkout, the billing portal, donation links, and journal purchase inside the Android app until Play Billing is live. A TWA that shows Stripe checkout can violate the Payments policy
6. On the Worker, verify purchase tokens with the Google Play Developer API, acknowledge purchases, and grant the same Plus entitlement used for Stripe
7. Handle Real-time developer notifications, restore purchases, and send users to Google Play to cancel
8. Keep Stripe for purchases started on the website outside the Play app
9. Update Data safety for purchase history from Google Play
10. Test with license testers on the internal track before production

Until then, leave the Android app free and do not add a Play Billing dependency.
