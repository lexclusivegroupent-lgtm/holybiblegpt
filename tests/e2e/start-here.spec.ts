import { expect, test, type Page } from '@playwright/test';
import { mockAsk } from './askMock';

async function installPuter(page: Page, { accepted }: { accepted: boolean }) {
  await page.addInitScript((isAccepted) => {
    if (isAccepted) localStorage.setItem('hbgpt_onboarding_accepted', 'true');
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
  }, accepted);
}

async function settle(page: Page) {
  await page.waitForFunction(() => !document.body.innerText.includes('Setting up Bible'), null, { timeout: 90_000 });
}

test('first visit shows one short welcome, then the app', async ({ page }) => {
  await installPuter(page, { accepted: false });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  const welcome = page.getByRole('dialog', { name: 'Holy Bible GPT' });
  await expect(welcome).toBeVisible();
  await expect(welcome.getByText(/study aid, not a pastor, priest, or spiritual authority/)).toBeVisible();
  await expect(welcome.getByText(/Reading, search, and AI study are free, with no question limit\./)).toBeVisible();
  await expect(welcome.getByRole('button', { name: 'Continue' })).toHaveCount(0);
  await welcome.getByRole('button', { name: /I Understand/ }).click();
  await expect(welcome).toHaveCount(0);
  await settle(page);
  await expect(page.getByRole('heading', { name: 'Ask a Bible question' })).toBeVisible();
});

test('the home screen leads with a question box and a King James link', async ({ page }) => {
  await installPuter(page, { accepted: true });
  for (const [width, height] of [[390, 844], [1280, 900]]) {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await settle(page);
    const box = page.getByRole('textbox', { name: 'Your Bible question' });
    const ask = page.getByRole('button', { name: 'Ask', exact: true });
    const kjv = page.getByRole('link', { name: 'Or open the King James Bible' });
    for (const el of [box, ask, kjv]) {
      await expect(el).toBeInViewport();
    }
    // Book grid and tool tiles are below the first screen on a phone.
    if (width === 390) {
      await expect(page.getByRole('button', { name: /Study with AI/i })).not.toBeInViewport();
    }
  }
});

test('asking from the home screen opens /study and answers', async ({ page }) => {
  await installPuter(page, { accepted: true });
  await mockAsk(page, 'Peace I leave with you.');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await settle(page);
  await page.getByRole('textbox', { name: 'Your Bible question' }).fill('What is grace?');
  await page.getByRole('button', { name: 'Ask', exact: true }).click();
  await expect(page).toHaveURL(/\/study$/);
  await expect(page.getByText('Peace I leave with you.')).toBeVisible();
});

test('/study opens the study helper directly', async ({ page }) => {
  await installPuter(page, { accepted: true });
  await page.goto('/study');
  await settle(page);
  await expect(page.getByRole('textbox')).toBeEnabled();
});

test('the open-the-Bible link goes to Genesis 1 in the KJV', async ({ page }) => {
  await installPuter(page, { accepted: true });
  await page.goto('/');
  await settle(page);
  await page.getByRole('link', { name: 'Or open the King James Bible' }).click();
  await expect(page).toHaveURL(/\/bible\/genesis\/1$/);
  await expect(page.getByText(/In the beginning God created the heaven and the earth/)).toBeVisible();
});

test('legal links sit at the bottom of the home page, not pinned over it', async ({ page }) => {
  await installPuter(page, { accepted: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await settle(page);
  const privacy = page.getByRole('link', { name: 'Privacy', exact: true });
  await expect(privacy).not.toBeInViewport();
  await privacy.scrollIntoViewIfNeeded();
  await expect(privacy).toBeInViewport();
});
