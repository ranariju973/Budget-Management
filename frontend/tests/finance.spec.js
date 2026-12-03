import { test, expect } from '@playwright/test';
const user = '00000000-0000-4000-8000-000000000001';
const token = id => `test.${Buffer.from(JSON.stringify({ id, exp: 4102444800 })).toString('base64url')}.test`;
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());

async function setup(page, day = today, extraExpenses = []) {
  const incomes = [{ _id: 'salary', title: 'Pay day', category: 'Salary', amount: 1000, date: day }];
  const expenses = [{ _id: 'groceries', title: 'Weekend groceries', category: 'Groceries', amount: 100, date: day }, ...extraExpenses];
  await page.addInitScript(t => localStorage.setItem('token', t), token(user));
  await page.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    const method = route.request().method();
    let data = [];
    if (url.pathname.endsWith('/auth/me')) data = { _id: user, name: 'Test Person', email: 'test@example.test' };
    else if (url.pathname.endsWith('/income-entries')) {
      if (method === 'POST') {
        const input = route.request().postDataJSON();
        expect(input.clientEntryId).toMatch(/^[0-9a-f-]{36}$/);
        data = { ...input, _id: input.clientEntryId };
        incomes.unshift(data);
      } else data = incomes;
    } else if (url.pathname.endsWith('/expenses')) data = expenses;
    else if (url.pathname.endsWith('/transactions')) {
      const rows = [...incomes.map(row => ({ ...row, record_type: 'income' })), ...expenses.map(row => ({ ...row, record_type: 'expense' }))]
        .filter(row => !url.searchParams.get('recordType') || row.record_type === url.searchParams.get('recordType'))
        .filter(row => !url.searchParams.has('month') || Number(row.date.slice(5, 7)) === Number(url.searchParams.get('month')));
      const limit = Number(url.searchParams.get('limit'));
      const currentPage = Number(url.searchParams.get('page'));
      data = {
        results: rows.slice((currentPage - 1) * limit, currentPage * limit).map(row => ({
          ...row, id: row.record_type + ':' + row._id, record_id: row._id, type: row.record_type,
        })),
        pagination: { total: rows.length, totalPages: Math.ceil(rows.length / limit) },
      };
    }
    else if (url.pathname.endsWith('/summary/months')) {
      const income = incomes.reduce((sum, item) => sum + Number(item.amount), 0);
      const expense = expenses.reduce((sum, item) => sum + Number(item.amount), 0);
      data = [{ key: day.slice(0, 7), income, expense, borrowed: 0, lent: 0, remainingBalance: income - expense }];
    }
    else if (url.pathname.endsWith('/dashboard')) {
      const current = Number(day.slice(5, 7)) === Number(url.searchParams.get('month'));
      const added = incomes.slice(0, -1).reduce((sum, item) => sum + Number(item.amount), 0);
      data = {
        incomes: current ? incomes : [], expenses: current ? expenses : [],
        summary: { remainingBalance: current ? 900 + added : 400 },
        dailyActivity: { date: day, credits: 1000 + added, debits: 100 },
      };
    }
    await route.fulfill({ json: data });
  });
  await page.goto('/');
  await expect(page.getByText('Budget balance', { exact: true })).toBeVisible();
}

test('dashboard shows the manual budget balance, recent transactions and income', async ({ page }) => {
  await setup(page);
  await expect(page.getByText('₹900.00', { exact: true })).toBeVisible();
  await expect(page.getByText('Pay day', { exact: true })).toBeVisible();
  await expect(page.getByText('Monthly Income', { exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Add income', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Lesson payment');
  await dialog.getByLabel('Amount').fill('12.25');
  await dialog.getByLabel('Category').selectOption('Freelance');
  await dialog.getByRole('button', { name: 'Add income' }).click();
  await expect(page.getByText('Lesson payment', { exact: true })).toBeVisible();
  await expect(page.getByText('₹912.25', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Previous month' }).click();
  await expect(page.getByText('₹400.00', { exact: true })).toBeVisible();
  await expect(page.getByText('+₹1,012.25', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'View all' }).click();
  await expect(page.getByRole('heading', { name: 'History' })).toBeVisible();
  await expect(page.getByText('Weekend groceries')).toBeVisible();
});

test('offline expense is durable and cannot sync as a different user', async ({ page, context }) => {
  await setup(page);
  await expect(page.getByText('Weekend groceries')).toBeVisible();
  await context.setOffline(true);
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Offline lunch');
  await dialog.getByLabel('Amount').fill('123.45');
  await dialog.getByRole('button', { name: 'Add expense' }).click();
  await expect(page.getByText('1 pending or rejected entries', { exact: false })).toBeVisible();
  const entries = await page.evaluate(id => JSON.parse(localStorage.getItem(`finkart:v2:${id}:queue`)), user);
  expect(entries).toHaveLength(1);
  expect(entries[0].owner).toBe(user);
  expect(entries[0].data.clientEntryId).toMatch(/^[0-9a-f-]{36}$/);
  await page.evaluate(t => localStorage.setItem('token', t), token('00000000-0000-4000-8000-000000000002'));
  let uploaded = false;
  await page.route('**/api/expenses', route => {
    if (route.request().method() === 'POST') uploaded = true;
    return route.fulfill({ json: [] });
  });
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  expect(await page.evaluate(id => JSON.parse(localStorage.getItem(`finkart:v2:${id}:queue`)).length, user)).toBe(1);
  expect(uploaded).toBe(false);
});

test('small viewport fits the shared dashboard and respects reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setup(page);
  await expect(page.getByText('Credited today')).toBeVisible();
  await expect(page.getByText('Debited today')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/dashboard-mobile.png', fullPage: true });
});

test('India midnight resets daily activity and preserves history', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-08T18:29:50Z') });
  await setup(page, '2026-11-08');
  await expect(page.getByText('+₹1,000.00', { exact: true }).first()).toBeVisible();
  await page.clock.runFor(10200);
  await expect(page.getByText('+₹0.00', { exact: true })).toBeVisible();
  await expect(page.getByText('Pay day')).toBeVisible();
});

test('History requests only one page and filters at the API', async ({ page }) => {
  const allRequests = [];
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.endsWith('/transactions')) allRequests.push(url.searchParams);
  });
  await setup(page, today, Array.from({length: 12}, (_, i) => ({
    _id: 'expense' + i, title: 'Extra expense ' + i, amount: i + 1, date: today,
  })));
  await page.getByRole('button', { name: 'View all' }).click();
  await expect(page.getByText('Page 1 of 2')).toBeVisible();
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page.getByText('Page 2 of 2')).toBeVisible();
  expect(allRequests.some(q => q.get('page') === '2' && q.get('limit') === '8')).toBe(true);
  await page.getByRole('button', { name: 'Income', exact: true }).last().click();
  await expect(page.getByText('1 matching')).toBeVisible();
  expect(allRequests.some(q => q.get('page') === '1' && q.get('recordType') === 'income')).toBe(true);
});

test('Quick Add renders an optimistic entry and rolls it back after a rejection', async ({ page }) => {
  await setup(page);
  await expect(page.getByText('₹900.00', { exact: true })).toBeVisible();
  let rejectSave;
  const waitForRejection = new Promise(resolve => { rejectSave = resolve; });
  await page.route('**/api/expenses', async route => {
    if (route.request().method() !== 'POST') return route.fallback();
    await waitForRejection;
    await route.fulfill({ status: 400, json: { message: 'Server rejected test entry' } });
  });
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Title').fill('Optimistic lunch');
  await dialog.getByLabel('Amount').fill('20');
  await dialog.getByRole('button', { name: 'Add expense', exact: true }).click();
  try {
    await expect(page.getByText('Optimistic lunch', { exact: true })).toBeVisible();
    await expect(page.getByText('₹880.00', { exact: true })).toBeVisible();
  } finally { rejectSave(); }
  await expect(page.getByText('Server rejected test entry')).toBeVisible();
  await expect(page.getByText('Optimistic lunch', { exact: true })).toHaveCount(0);
  await expect(page.getByText('₹900.00', { exact: true })).toBeVisible();
});

for (const entry of [
  { label: 'Income', action: 'Add income', field: 'Title', value: 'Wave salary', endpoint: 'income-entries' },
  { label: 'Expense', action: 'Add expense', field: 'Title', value: 'Wave groceries', endpoint: 'expenses' },
  { label: 'Borrow', action: 'Add borrow', field: 'Borrowed from', value: 'Alex', endpoint: 'borrows' },
  { label: 'Lend', action: 'Add lend', field: 'Lent to', value: 'Sam', endpoint: 'lends' },
]) {
  test(`Quick Add wave confirms ${entry.label.toLowerCase()} and closes`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    if (entry.label === 'Lend') {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript(() => localStorage.setItem('darkMode', 'true'));
    }
    await setup(page);
    let posts = 0;
    await page.route(`**/api/${entry.endpoint}`, async route => {
      if (route.request().method() !== 'POST') return route.fallback();
      posts++;
      await route.fulfill({ json: { ...route.request().postDataJSON(), _id: 'wave-test' } });
    });
    await page.getByRole('button', { name: entry.label === 'Income' ? 'Quick add' : 'Add expense', exact: true }).first().click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: entry.label, exact: true }).click();
    await dialog.getByLabel('Amount').fill('42.50');
    await dialog.getByLabel(entry.field, { exact: true }).fill(entry.value);
    if (entry.label === 'Lend' || entry.label === 'Income') await page.screenshot({ path: `test-results/quick-add-${entry.label.toLowerCase()}.png` });
    await dialog.getByRole('button', { name: entry.action, exact: true }).click();
    await expect(dialog.getByRole('heading', { name: 'Entry saved', exact: true })).toBeVisible();
    await expect(dialog.getByRole('status')).toContainText('₹42.50');
    await expect(dialog).toBeHidden({ timeout: 10000 });
    expect(posts).toBe(1);
  });
}

test('Quick Add keeps failed values and fits mobile without WebGL', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, ...args) {
      return type === 'webgl2' ? null : getContext.call(this, type, ...args);
    };
  });
  await setup(page);
  await page.route('**/api/expenses', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 400, json: { message: 'Rejected entry' } }) : route.fallback());
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Amount').fill('25');
  await dialog.getByLabel('Title', { exact: true }).fill('Keep my details');
  await dialog.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('could not be saved');
  await expect(dialog.getByLabel('Title', { exact: true })).toHaveValue('Keep my details');
  await expect(dialog.getByLabel('Amount')).toHaveValue('25');
  expect(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
  await page.screenshot({ path: 'test-results/quick-add-mobile.png' });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('Quick Add opening bends the form without replacing its DOM', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await setup(page);
  await page.getByRole('button', { name: 'Add expense', exact: true }).click();
  const dialog = page.getByRole('dialog');
  const amount = dialog.getByLabel('Amount');
  const original = await amount.elementHandle();
  await expect(dialog.locator('canvas').first()).toBeVisible();
  await page.waitForTimeout(300); // Inspect the travelling lens, after anticipation.
  await page.screenshot({ path: 'test-results/quick-add-opening-wave.png' });
  await expect(amount).toBeEnabled({ timeout: 5000 });
  expect(await original.evaluate(el => el.isConnected)).toBe(true);
  await amount.fill('28.50');
  await dialog.getByLabel('Title', { exact: true }).fill('Coffee and a catch up');
  await page.mouse.move(0, 0);
  await page.screenshot({ path: 'test-results/quick-add-revised.png' });
  await dialog.getByRole('button', { name: 'Add expense', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Entry saved', exact: true })).toBeVisible();
  await expect(dialog.locator('canvas').first()).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: 'test-results/quick-add-saving-wave.png' });
  await expect(dialog).toBeHidden({ timeout: 7000 });
});
