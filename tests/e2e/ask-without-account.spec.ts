import { expect, test, type Page } from '@playwright/test';
import { mockAsk, mockAskError, mockAskTokens } from './askMock';

// A first-time visitor: not signed in. Any call into Puter's AI or sign-in
// is recorded, because the study helper must not need either.
async function installSignedOutPuter(page: Page, { signedIn = false } = {}) {
  await page.addInitScript((startSignedIn) => {
    localStorage.setItem('hbgpt_onboarding_accepted', 'true');
    const calls = { chat: 0, signIn: 0 };
    (window as unknown as { __puterCalls: typeof calls }).__puterCalls = calls;
    window.puter = {
      authToken: startSignedIn ? 'test-token' : '',
      ai: {
        chat: async () => {
          calls.chat += 1;
          if (!startSignedIn) throw new Error('Popup blocked by the browser');
          return { text: 'Answer from the signed-in backup.' };
        },
      },
      auth: {
        isSignedIn: () => startSignedIn,
        signIn: async () => { calls.signIn += 1; throw new Error('Popup blocked by the browser'); },
        signOut: async () => {},
        getUser: async () => ({ username: 'reader' }),
      },
    };
  }, signedIn);
}

async function settle(page: Page) {
  await page.waitForFunction(() => !document.body.innerText.includes('Setting up Bible'), null, { timeout: 90_000 });
}

async function puterCalls(page: Page) {
  return page.evaluate(() => (window as unknown as { __puterCalls: { chat: number; signIn: number } }).__puterCalls);
}

const ANSWER = 'SCRIPTURE\n"What time I am afraid, I will trust in thee."\n— Psalms 56:3 (KJV)\n\nTrust God when you are afraid.';

for (const [label, width, height] of [['phone', 390, 844], ['desktop', 1280, 900]] as const) {
  test(`a signed-out visitor gets an answer with no sign-in window (${label})`, async ({ page }) => {
    await installSignedOutPuter(page);
    const bodies = await mockAsk(page, ANSWER);
    await page.setViewportSize({ width, height });
    await page.goto('/study');
    await settle(page);
    const box = page.getByRole('textbox');
    await expect(box).toBeEnabled();
    await box.fill('How do I deal with fear?');
    await page.getByRole('button', { name: 'Send' }).click();
    await expect(page.getByText('Trust God when you are afraid.')).toBeVisible();
    await expect(page.getByText(/What time I am afraid, I will trust in thee\./)).toBeVisible();
    // The stored KJV matches, so there is no quotation warning.
    await expect(page.getByText(/^Quotation check$/i)).toHaveCount(0);
    await expect(page.getByText('Accounts are free')).toHaveCount(0);
    expect(await puterCalls(page)).toEqual({ chat: 0, signIn: 0 });

    // The browser sends the conversation and mode, never a system prompt.
    const sent = bodies[0] as { mode: string; translation: string; messages: { role: string; content: string }[] };
    expect(sent.mode).toBe('chat');
    expect(sent.translation).toBe('KJV');
    expect(sent.messages.every((m) => m.role === 'user' || m.role === 'assistant')).toBe(true);
    expect(sent.messages.at(-1)!.content).toBe('How do I deal with fear?');
    expect(sent.messages.at(-1)!.content).not.toContain('RETRIEVED SCRIPTURE');
  });
}

test('a quotation that does not match the stored KJV gets a note', async ({ page }) => {
  await installSignedOutPuter(page);
  await mockAsk(page, 'SCRIPTURE\n"For God so loved the world that he gave his only Son"\n— John 3:16 (KJV)\n\nGod loves the world.');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/study');
  await settle(page);
  await page.getByRole('textbox').fill('What does John 3:16 mean?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('God loves the world.')).toBeVisible();
  await expect(page.getByText(/^Quotation check$/i)).toBeVisible();
  await expect(page.getByText(/does not match the stored King James text word for word/)).toBeVisible();
});

test('a busy or limited helper shows a clear message and no sign-in window', async ({ page }) => {
  await installSignedOutPuter(page);
  await mockAskError(page, 429, {
    code: 'rate_limited',
    error: 'You are asking faster than the free study helper allows. Please wait a minute and try again.',
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/study');
  await settle(page);
  await page.getByRole('textbox').fill('What is grace?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText(/asking faster than the free study helper allows/)).toBeVisible();
  await expect(page.getByText('Accounts are free')).toHaveCount(0);
  await expect(page.getByRole('textbox')).toBeEnabled();
  expect(await puterCalls(page)).toEqual({ chat: 0, signIn: 0 });
});

test('a signed-in reader falls back to Puter when the helper is down', async ({ page }) => {
  await installSignedOutPuter(page, { signedIn: true });
  await mockAskError(page, 503, { code: 'daily_limit', error: "The free study helper has reached today's limit." });
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/study');
  await settle(page);
  await page.getByRole('textbox').fill('What is grace?');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Answer from the signed-in backup.')).toBeVisible();
  expect((await puterCalls(page)).chat).toBe(1);
});

test('verse numbers sent as number tokens are kept', async ({ page }) => {
  await installSignedOutPuter(page);
  await mockAskTokens(page, ['SCRIPTURE\n"What time I am afraid, I will trust in thee."\n— Psalms ', 56, ':', 3, ' (KJV)\n\nRead Psalms ', 56, ' today.']);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/study');
  await settle(page);
  await page.getByRole('textbox').fill('Fear');
  await page.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('— Psalms 56:3 (KJV)')).toBeVisible();
  await expect(page.getByText('Read Psalms 56 today.')).toBeVisible();
  await expect(page.getByText(/^Quotation check$/i)).toHaveCount(0);
});
