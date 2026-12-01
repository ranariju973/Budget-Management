const { test } = require('node:test');
const assert = require('node:assert/strict');
const { indiaDate, monthlySummary, validateEntry } = require('../utils/finance');

test('India day changes at 18:30 UTC', () => {
  assert.equal(indiaDate('2026-11-08T18:29:59Z'), '2026-11-08');
  assert.equal(indiaDate('2026-11-08T18:30:00Z'), '2026-11-09');
});

test('monthly budget subtracts expenses and outstanding lends, keeping borrowed principal separate', () => {
  const summary = monthlySummary({ month: 11, year: 2026 },
    [{ amount: '125.10' }, { amount: '0.20' }], [{ amount: '0.30' }, { amount: 10 }],
    [{ amount: 100 }], [{ amount: 30, is_paid: false }, { amount: 25, is_paid: true }]);
  assert.deepEqual(summary, { month: 11, year: 2026, income: 125.3, totalExpenses: 10.3,
    totalBorrowing: 100, totalLent: 55, remainingBalance: 85 });
});
test('financial validation rejects unsafe amounts and invalid dates', () => {
  for (const amount of [-1, 0, 'NaN', '1.001', '1e2']) assert.throws(() => validateEntry('income', { title: 'Pay', amount, date: '2026-11-08' }));
  assert.throws(() => validateEntry('income', { title: 'Pay', amount: 1, date: '2026-02-31' }));
});
