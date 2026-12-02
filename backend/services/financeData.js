const { supabaseAdmin: db } = require("../config/supabase");
const { monthRange, indiaDate } = require("../utils/finance");
const { mapToApi } = require("../utils/supabaseCrudFactory");

async function allRows(makeQuery) {
  const rows = [];
  for (let page = 0; ; page++) {
    const { data, error } = await makeQuery().range(
      page * 1000,
      (page + 1) * 1000 - 1,
    );
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

async function dailyActivity(userId, date) {
  const { data, error } = await db.from("manual_daily_activity")
    .select("credits,debits").eq("user_id", userId).eq("date", date).maybeSingle();
  if (error) throw error;
  return { date, credits: Number(data?.credits || 0), debits: Number(data?.debits || 0) };
}

function summaryFromTotals(range, totals) {
  const { income = 0, expense = 0, borrowed = 0, lent = 0, outstanding_lent = 0 } = totals || {};
  const remaining = [income, expense, outstanding_lent].map(amount => Math.round(Number(amount) * 100));
  return {
    month: range.month, year: range.year,
    income: Number(income), totalExpenses: Number(expense), totalBorrowing: Number(borrowed), totalLent: Number(lent),
    remainingBalance: (remaining[0] - remaining[1] - remaining[2]) / 100,
  };
}

async function monthlyTotals(userId) {
  const rows = await allRows(() => db.from("manual_monthly_totals").select("month_start,income,expense,borrowed,lent,outstanding_lent")
    .eq("user_id", userId).order("month_start", { ascending: false }));
  return rows.map(row => ({
    key: row.month_start.slice(0, 7),
    income: Number(row.income), expense: Number(row.expense), borrowed: Number(row.borrowed), lent: Number(row.lent),
    remainingBalance: summaryFromTotals({}, row).remainingBalance,
  }));
}

async function summaryData(userId, month, year) {
  const range = monthRange(month, year);
  const [activity, totals] = await Promise.all([
    dailyActivity(userId, indiaDate()),
    db.from("manual_monthly_totals").select("income,expense,borrowed,lent,outstanding_lent")
      .eq("user_id", userId).eq("month_start", range.start).maybeSingle(),
  ]);
  if (totals.error) throw totals.error;
  return { summary: summaryFromTotals(range, totals.data), dailyActivity: activity };
}

async function dashboardData(userId, month, year) {
  const range = monthRange(month, year);
  const tables = ["income_entries", "expenses", "borrows", "lends"];
  const [finance, ...rows] = await Promise.all([
    summaryData(userId, month, year),
    ...tables.map((table) =>
      allRows(() =>
        db
          .from(table)
          .select("*")
          .eq("user_id", userId)
          .gte("date", range.start)
          .lte("date", range.end)
          .order("date", { ascending: false })
          .order("id"),
      ),
    ),
  ]);
  const [incomes, expenses, borrows, lends] = rows;
  const fieldMap = {
    dueDate: "due_date",
    personName: "person_name",
    isPaid: "is_paid",
    paidDate: "paid_date",
  };
  return {
    ...finance,
    incomes: incomes.map((r) => mapToApi(r)),
    expenses: expenses.map((r) => mapToApi(r)),
    borrows: borrows.map((r) => mapToApi(r, fieldMap)),
    lends: lends.map((r) => mapToApi(r, fieldMap)),
  };
}
module.exports = { allRows, dashboardData, summaryData, monthlyTotals };
