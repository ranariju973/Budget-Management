const { supabaseAdmin: db } = require("../config/supabase");
const { monthlySummary, monthRange, indiaDate } = require("../utils/finance");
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

async function dashboardData(userId, month, year) {
  const range = monthRange(month, year);
  const tables = ["income_entries", "expenses", "borrows", "lends"];
  const [activity, ...rows] = await Promise.all([
    dailyActivity(userId, indiaDate()),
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
    summary: monthlySummary(range, incomes, expenses, borrows, lends),
    incomes: incomes.map((r) => mapToApi(r)),
    expenses: expenses.map((r) => mapToApi(r)),
    borrows: borrows.map((r) => mapToApi(r, fieldMap)),
    lends: lends.map((r) => mapToApi(r, fieldMap)),
    dailyActivity: activity,
  };
}
module.exports = { allRows, dashboardData };
