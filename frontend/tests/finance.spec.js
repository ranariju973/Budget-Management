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
  await expect(page.getByRole('button', { name: 'Waiting for connection' })).toBeVisible();
  await page.getByRole('button', { name: 'Waiting for connection' }).click();
  await expect(page.getByText('1 changes saved on this device.', { exact:false })).toBeVisible();
  await page.getByRole('button', { name:'Close sync details' }).click();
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

test('editing an entry uses the ember wave and confirms the saved changes', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setup(page);
  let input;
  await page.route('**/api/expenses/groceries', async route => {
    input = route.request().postDataJSON();
    await route.fulfill({ json: { ...input, _id: 'groceries' } });
  });
  await page.getByRole('button', { name: 'Expenses', exact: true }).first().click();
  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Edit entry' });
  await dialog.getByLabel('Amount').fill('125');
  await dialog.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('updated successfully');
  expect(input.amount).toBe(125);
  await expect(dialog).toBeHidden({ timeout: 7000 });
});

test('delete confirmation cancels safely, retains failures and waves after success', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setup(page);
  let deletes = 0;
  let reject = true;
  await page.route('**/api/expenses/groceries', async route => {
    expect(route.request().method()).toBe('DELETE');
    deletes++;
    await route.fulfill({ status: reject ? 400 : 200, json: reject ? { message: 'Cannot delete this entry' } : {} });
  });
  await page.getByRole('button', { name: 'Expenses', exact: true }).first().click();
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  let dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Weekend groceries');
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(deletes).toBe(0);
  await page.getByRole('button', { name: 'Delete', exact: true }).first().click();
  dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Delete entry', exact: true }).click();
  await expect(dialog.getByRole('alert')).toBeVisible();
  expect(deletes).toBe(1);
  reject = false;
  await dialog.getByRole('button', { name: 'Delete entry', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('Entry deleted');
  expect(deletes).toBe(2);
  await expect(dialog).toBeHidden({ timeout: 7000 });
});

test('goal editing and removal use the shared action card', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setup(page);
  let goal = { _id: 'goal1', category: 'Groceries', limit: 300 };
  await page.route('**/api/budget-goals*', async route => {
    if (route.request().method() === 'POST') goal = { ...goal, ...route.request().postDataJSON() };
    await route.fulfill({ json: [goal] });
  });
  await page.route('**/api/budget-goals/goal1', route => route.fulfill({ json: {} }));
  await page.getByRole('button', { name: 'Goals', exact: true }).first().click();
  await page.getByRole('button').filter({ hasText: '₹300.00' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Monthly limit').fill('500');
  await dialog.getByRole('button', { name: 'Save limit', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('Goal updated');
  expect(goal.limit).toBe(500);
  await expect(dialog).toBeHidden({ timeout: 7000 });
  await page.getByRole('button', { name: 'Remove goal' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Remove goal', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Goal removed');
});

test('repayment uses the shared wave confirmation and sends one mutation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await setup(page);
  const debt = { _id: 'debt1', personName: 'Alex', reason: 'Lunch', amount: 50, date: today, isPaid: false };
  let writes = 0;
  await page.route('**/api/borrows', route => route.fulfill({ json: [debt] }));
  await page.route('**/api/borrows/debt1/mark-paid', route => {
    writes++;
    debt.isPaid = true;
    return route.fulfill({ json: debt });
  });
  await page.getByRole('button', { name: 'Borrowing', exact: true }).first().click();
  await page.getByRole('button', { name: 'Mark repaid', exact: true }).click();
  const dialog = page.getByRole('dialog');
  expect(writes).toBe(0);
  await dialog.getByRole('button', { name: 'Mark repaid', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('Repayment recorded');
  expect(writes).toBe(1);
});

test('shared group and account dialogs use the ember wave and cancel safely', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await setup(page);
  let accountDeletes = 0;
  await page.route('**/api/auth/account', route => { accountDeletes++; return route.fulfill({ json: {} }); });
  await page.getByRole('button', { name: 'Delete account', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('canvas').first()).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Delete account', exact: true })).toBeEnabled();
  await page.screenshot({ path: 'test-results/ember-action-dialog.png' });
  await dialog.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialog).toBeHidden();
  expect(accountDeletes).toBe(0);
  await page.getByRole('button', { name: 'Split', exact: true }).first().click();
  await page.getByRole('button', { name: 'Create group', exact: true }).click();
  await expect(page.getByRole('dialog').locator('canvas').first()).toBeVisible();
  await expect(page.getByRole('dialog').getByLabel('Group name')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
});

 test('cloud details and notification plates respect the phone safe area', async ({page,context}) => {
  await page.setViewportSize({width:390,height:844});
  await setup(page);
  await page.evaluate(()=>document.documentElement.style.setProperty('--safe-top','34px'));
  await context.setOffline(true);
  const cloud=page.getByRole('button',{name:'Waiting for connection'});
  await expect(cloud).toBeVisible();
  expect((await cloud.boundingBox()).y).toBeGreaterThan(34);
  await cloud.click();
  const details=page.getByRole('dialog',{name:'Cloud sync details'});
  await expect(details).toBeVisible();
  expect((await details.boundingBox()).y).toBeGreaterThan(34);
  await page.screenshot({path:'/private/tmp/finkart-cloud-sync.png'});
  await page.getByRole('button',{name:'Close sync details'}).click();
  await page.evaluate(()=>{ const button=document.querySelector('button'); button?.dispatchEvent(new Event('offline')); });
 });

test('notification plates render below the Android status bar in both orientations', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.setViewportSize({width:390,height:844});
  await setup(page);
  await page.evaluate(()=>document.documentElement.style.setProperty('--safe-top','34px'));
  await page.route('**/api/expenses', route=>route.request().method()==='POST'?route.fulfill({status:400,json:{message:'Please review this entry'}}):route.fallback());
  await page.getByRole('button',{name:'Add expense',exact:true}).click();
  const dialog=page.getByRole('dialog');
  await dialog.getByLabel('Title',{exact:true}).fill('Notification test');
  await dialog.getByLabel('Amount').fill('10');
  await dialog.getByRole('button',{name:'Add expense',exact:true}).click();
  const plate=page.locator('.status-toast-host .ow-plate').first();
  await expect(plate).toContainText('Please review this entry');
  expect((await plate.boundingBox()).y).toBeGreaterThanOrEqual(46);
  await plate.hover();
  await page.screenshot({path:'/private/tmp/finkart-status-plate.png'});
  await page.setViewportSize({width:844,height:390});
  expect((await plate.boundingBox()).y).toBeGreaterThanOrEqual(46);
});

test('native pending entry replaces its optimistic copy during slow offline refresh', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await setup(page);
  await page.evaluate(()=>{
    let entries=[];
    window.ReactNativeWebView={postMessage:raw=>{
      const m=JSON.parse(raw);
      if(m.path==='/native/status') window.finkartReply({id:m.id,data:{online:false,entries}});
      else if(m.path==='/expenses'&&m.method==='POST'){
        entries=[{id:m.body.clientEntryId,kind:'expense',payload:m.body,state:'pending'}];
        window.finkartReply({id:m.id,data:{...m.body,_id:'pending:'+m.body.clientEntryId,pending:true}});
      }
      // Leave refresh reads outstanding to reproduce a slow native connection.
    }};
  });
  await page.getByRole('button',{name:'Add expense',exact:true}).click();
  const form=page.getByRole('dialog');
  await form.getByLabel('Title',{exact:true}).fill('Native pending expense');
  await form.getByLabel('Amount').fill('12.34');
  await form.getByRole('button',{name:'Add expense',exact:true}).click();
  await expect(page.getByText('₹887.66',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Waiting for connection'})).toBeVisible();
  await expect(page.getByText('₹875.32',{exact:true})).toHaveCount(0);
});

test('mobile chart defaults to today and keeps its summary below the heading',async({page})=>{
 await page.setViewportSize({width:390,height:844});
 const older=today.slice(0,8)+(today.endsWith('01')?'02':'01');
 await setup(page,today,[{_id:'peak',title:'Earlier peak',amount:900,category:'Bills',date:older}]);
 const chart=page.locator('[data-chart="bars"]').first(),summary=chart.locator('[data-chart-summary]');
 await expect(summary).toContainText('100.00');
 const heading=page.getByRole('heading',{name:'Spending overview'});
 expect((await summary.boundingBox()).y).toBeGreaterThan((await heading.boundingBox()).y);
 const buttons=await page.getByRole('button',{name:/^Add (income|expense)$/}).all();
 const boxes=await Promise.all(buttons.map(b=>b.boundingBox()));
 expect(Math.abs((Math.min(...boxes.map(b=>b.x))+Math.max(...boxes.map(b=>b.x+b.width)))/2-195)).toBeLessThan(3);
 await page.screenshot({path:'/private/tmp/finkart-brand-mobile.png',fullPage:true});
});
test('Search date filters are labeled visible and reject reversed ranges',async({page})=>{
 await page.setViewportSize({width:390,height:844});await setup(page);
 await page.getByRole('button',{name:'Search',exact:true}).last().click();
 const start=page.getByLabel('Start date'),end=page.getByLabel('End date');
 await expect(start).toBeVisible();await expect(end).toBeVisible();
 await start.fill('2026-12-20');await end.fill('2026-12-01');
 await expect(page.getByRole('alert')).toContainText('Start date must be');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:'/private/tmp/finkart-search-mobile.png',fullPage:true});
});
test('authentication failures and native handoffs use the shared status plates once',async({page})=>{
 await page.route('**/api/auth/login',r=>r.fulfill({status:401,json:{message:'Incorrect credentials'}}));
 await page.goto('/login');await page.getByLabel('Email',{exact:true}).fill('person@example.test');await page.getByLabel('Password',{exact:true}).fill('testpassword');
 await page.getByRole('button',{name:'Sign in',exact:true}).click();
 await expect(page.locator('.status-toast-host .ow-plate')).toContainText('Incorrect credentials');
 await page.evaluate(()=>{for(let i=0;i<2;i++)window.dispatchEvent(new CustomEvent('finkart-auth-notice',{detail:{id:'test-auth-notice',kind:'success',title:'Signed in successfully'}}));});
 await expect(page.locator('.status-toast-host .ow-plate').filter({hasText:'Signed in successfully'})).toHaveCount(1);
});
test('chart shows zero today and rolls its default selection at India midnight',async({page})=>{
 await page.clock.install({time:new Date('2026-12-04T18:29:55Z')});await setup(page,'2026-12-01');
 const summary=page.locator('[data-chart="bars"] [data-chart-summary]');await expect(summary).toContainText('0.00');await expect(summary).toContainText('Dec 4, 2026');
 await page.clock.fastForward(6000);await expect(summary).toContainText('Dec 5, 2026');
});
