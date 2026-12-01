import type { Page } from '@playwright/test';

// Answers POST /api/ask the way Workers AI streams: server-sent events with
// {"response": "..."} pieces, then [DONE]. Returns the request bodies seen.
export async function mockAsk(page: Page, answer: string) {
  const bodies: unknown[] = [];
  await page.route('**/api/ask', async (route) => {
    bodies.push(route.request().postDataJSON());
    const words = answer.split(/(?<= )/);
    const events = words.map((w) => `data: ${JSON.stringify({ response: w })}\n\n`).join('') + 'data: [DONE]\n\n';
    await route.fulfill({
      status: 200,
      headers: { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store' },
      body: events,
    });
  });
  return bodies;
}

export async function mockAskError(page: Page, status: number, body: { code: string; error: string }) {
  await page.route('**/api/ask', (route) => route.fulfill({
    status,
    headers: { 'content-type': 'application/json; charset=utf-8' },
    body: JSON.stringify(body),
  }));
}

// Workers AI sometimes sends a number token as a JSON number in "response".
export async function mockAskTokens(page: Page, tokens: (string | number)[]) {
  await page.route('**/api/ask', (route) => route.fulfill({
    status: 200,
    headers: { 'content-type': 'text/event-stream; charset=utf-8' },
    body: tokens.map((t) => `data: ${JSON.stringify({ response: t, p: 'x' })}\n\n`).join('') + 'data: [DONE]\n\n',
  }));
}
