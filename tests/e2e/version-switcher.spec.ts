import { expect, test, type Page } from '@playwright/test';
import { mockAsk } from './askMock';

async function installPuter(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem('hbgpt_onboarding_accepted', 'true');
    window.puter = {
      authToken: '',
      ai: { chat: async () => ({ text: 'Peace I leave with you.' }) },
      auth: {
        isSignedIn: () => false,
        signIn: async () => {},
        signOut: async () => {},
        getUser: async () => ({ username: 'reader' }),
      },
    };
  });
}

async function settle(page: Page) {
  await page.waitForFunction(() => !document.body.innerText.includes('Setting up Bible'), null, { timeout: 90_000 });
}

test('the reader starts in the KJV and can switch to the BSB', async ({ page }) => {
  await installPuter(page);
  const versionRequests: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (url.includes('/bible/') && url.endsWith('.json')) versionRequests.push(url);
  });
  await page.goto('/bible/genesis/1');
  await settle(page);
  await expect(page.getByText(/In the beginning God created the heaven and the earth/)).toBeVisible();
  await expect(page.getByText('Holy Scripture · KJV')).toBeVisible();
  expect(versionRequests.some((url) => url.includes('/bible/kjv.json'))).toBe(true);
  expect(versionRequests.some((url) => url.includes('/bible/bsb.json'))).toBe(false);

  await page.locator('#reader-translation').selectOption('BSB');
  await expect(page.getByText(/In the beginning God created the heavens and the earth/)).toBeVisible();
  await expect(page.getByText('Holy Scripture · BSB')).toBeVisible();
  await expect(page.getByText(/In the beginning God created the heaven and the earth/)).toHaveCount(0);

  await page.reload();
  await settle(page);
  await expect(page.locator('#reader-translation')).toHaveValue('BSB');
  await expect(page.getByText('Holy Scripture · BSB')).toBeVisible();
});

test('the study helper sends the selected version', async ({ page }) => {
  await installPuter(page);
  const bodies = await mockAsk(page, 'SCRIPTURE\n"For God so loved the world that He gave His one and only Son, that everyone who believes in Him shall not perish but have eternal life."\n— John 3:16 (BSB)\n\nGod loves the world.');
  await page.goto('/study');
  await settle(page);
  await page.locator('#study-translation').selectOption('BSB');
  await page.getByRole('textbox').fill('What does John 3:16 mean?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(/one and only Son/)).toBeVisible();
  const sent = bodies[0] as { translation: string };
  expect(sent.translation).toBe('BSB');
});
