import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';

test('the web manifest meets Trusted Web Activity icon requirements', () => {
  const manifest = JSON.parse(readFileSync(new URL('../public/manifest.json', import.meta.url), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.start_url, '/');
  const icons = manifest.icons || [];
  const maskable512 = icons.find((icon) =>
    icon.sizes === '512x512' && String(icon.purpose || '').split(/\s+/).includes('maskable'),
  );
  assert.ok(maskable512, 'TWA install needs a 512x512 maskable icon');
  assert.equal(maskable512.src, '/icons/android-chrome-512x512.png');
  assert.ok(existsSync(new URL('../public/icons/android-chrome-512x512.png', import.meta.url)));
});

test('the service worker is present for offline fallback', () => {
  const source = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.match(source, /addEventListener\('fetch'/);
  assert.match(source, /caches\.open/);
});

test('assetlinks.json delegates holybiblegpt.com to the Play app-signing certificate', () => {
  const raw = readFileSync(new URL('../public/.well-known/assetlinks.json', import.meta.url), 'utf8');
  const statements = JSON.parse(raw);
  assert.equal(statements.length, 1);
  assert.deepEqual(statements[0].relation, ['delegate_permission/common.handle_all_urls']);
  assert.equal(statements[0].target.namespace, 'android_app');
  assert.equal(statements[0].target.package_name, 'com.christiansdeck.holybiblegpt');
  assert.deepEqual(statements[0].target.sha256_cert_fingerprints, [
    'A7:55:5C:F1:18:42:00:3A:5E:24:34:50:DB:A3:41:9B:38:B2:61:2A:E4:91:CF:EE:2E:16:1A:63:19:23:D6:2C',
  ]);
  assert.doesNotMatch(raw, /REPLACE_WITH_PLAY_APP_SIGNING_SHA256/);
});
