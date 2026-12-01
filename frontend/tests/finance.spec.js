import { test, expect } from '@playwright/test';
const user = '00000000-0000-4000-8000-000000000001';
const token = id => `test.${Buffer.from(JSON.stringify({ id, exp: 4102444800 })).toString('base64url')}.test`;
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
async function setup(page, day = today) {
  const entries = [];
  await page.addInitScript(t => localStorage.setItem('token', t), token(user));
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url()); let data = [];
    if (url.pathname.endsWith('/auth/me')) data = { _id: user, name: 'Test Person', email: 'test@example.test' };
    else if (url.pathname.endsWith('/income-entries') && route.request().method() === 'POST') {
      const input = route.request().postDataJSON();
      expect(input.clientEntryId).toMatch(/^[0-9a-f-]{36}$/);
      data = { ...input, id: input.clientEntryId, direction: 'credit', type: 'income', source: 'manual' };
      entries.unshift(data);
    } else if (url.pathname.endsWith('/dashboard')) {
      const current = Number(day.slice(5, 7)) === Number(url.searchParams.get('month'));
      data = { summary: { income: 1000, totalExpenses: 100, totalBorrowing: 50, totalLent: 20, remainingBalance: current ? 880 + entries.reduce((sum, item) => sum + item.amount, 0) : 400 },
        dailyActivity: { date: day, credits: 150 + entries.reduce((sum, item) => sum + item.amount, 0), debits: 20 } };
    } else if (url.pathname.endsWith('/transactions')) data = {
      results: [...entries, { id: 'income:1', title: 'Pay day', amount: 100, date: day, direction: 'credit', type: 'income', source: 'manual' }],
      pagination: { page: 1, limit: 15, total: 1, totalPages: 1 }
    };
    await route.fulfill({ json: data });
  });
  await page.goto('/');
  await expect(page.getByText('Budget balance', { exact: true })).toBeVisible();
}
test('dashboard shows budget balance, combined history and income quick add', async ({ page }) => {
  await setup(page);
  await expect(page.getByText('₹880', { exact: true })).toBeVisible();
  await expect(page.getByText('Pay day', { exact: true })).toBeVisible();
  await expect(page.getByText('Monthly Income', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Quick add', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Income', exact: true }).click();
  await expect(dialog.getByRole('button', { name: 'Save income' })).toBeVisible();
  await dialog.getByLabel('What is it for?').fill('Lesson payment');
  await dialog.getByLabel('Amount (₹)').fill('12.25');
  await dialog.getByRole('button', { name: 'Save income' }).click();
  await expect(page.getByText('Lesson payment', { exact: true })).toBeVisible();
  await expect(page.getByText('₹892.25', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(page.getByText('₹400', { exact: true })).toBeVisible();
  await expect(page.getByText('+₹162.25', { exact: true })).toBeAttached();

});
test('offline entry is durable and cannot sync as a different user', async ({ page, context }) => {
  await setup(page); await context.setOffline(true);
  await page.getByRole('button', { name: 'Quick add', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('What is it for?').fill('Offline lunch');
  await dialog.getByLabel('Amount (₹)').fill('123.45');
  await dialog.getByRole('button', { name: 'Save expense' }).click();
  await expect(page.getByText('1 pending or rejected entries', { exact: false })).toBeVisible();
  const entries = await page.evaluate(id => JSON.parse(localStorage.getItem(`finkart:v2:${id}:queue`)), user);
  expect(entries).toHaveLength(1); expect(entries[0].owner).toBe(user); expect(entries[0].data.clientEntryId).toMatch(/^[0-9a-f-]{36}$/);
  await page.evaluate(t => localStorage.setItem('token', t), token('00000000-0000-4000-8000-000000000002'));
  let uploaded = false; await page.route('**/api/expenses', route => { uploaded = true; return route.fulfill({ json: {} }); });
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(async () => page.evaluate(id => JSON.parse(localStorage.getItem(`finkart:v2:${id}:queue`)).length, user)).toBe(1);
  expect(uploaded).toBe(false);
});
test('small screen and reduced motion retain both daily values without sliding', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await page.emulateMedia({ reducedMotion: 'reduce' });
  await setup(page); await expect(page.locator('.balance-daily-static')).toBeVisible();
  await expect(page.getByText('Today’s credits', { exact: true })).toBeVisible();
  await expect(page.getByText('Today’s debits', { exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/dashboard-mobile.png', fullPage: true });
});

test('daily slide changes after four seconds and resets at India midnight', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-08T18:29:50Z') });
  await setup(page, '2026-11-08');
  const track = page.locator('.balance-daily-track');
  await expect(track).toHaveAttribute('style', /translateY\(0px\)/);
  await page.clock.runFor(4100);
  await expect(track).toHaveAttribute('style', /translateY\(-32px\)/);
  await page.clock.runFor(6100);
  await expect(track.getByText('+₹0', { exact: true })).toBeAttached();
  await expect(track.getByText('−₹0', { exact: true })).toBeAttached();
  await expect(page.getByText('Pay day')).toBeVisible();
});
