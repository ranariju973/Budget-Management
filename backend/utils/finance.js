const INDIA_ZONE = "Asia/Kolkata";
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function indiaDate(value = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: INDIA_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function validDate(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().slice(0, 10) === value
  );
}

function paise(value, { signed = false } = {}) {
  const s = String(value).trim();
  if (!(signed ? /^-?\d+(?:\.\d{1,2})?$/ : /^\d+(?:\.\d{1,2})?$/).test(s))
    throw new Error("Enter an amount with at most two decimal places");
  const n = Math.round(Number(s) * 100);
  if (!Number.isSafeInteger(n) || Math.abs(n) > 999999999999)
    throw new Error("Amount is too large");
  return n;
}

function monthRange(month, year) {
  const today = indiaDate();
  const m = Number(month || today.slice(5, 7));
  const y = Number(year || today.slice(0, 4));
  if (
    !Number.isInteger(m) ||
    m < 1 ||
    m > 12 ||
    !Number.isInteger(y) ||
    y < 1900 ||
    y > 2200
  )
    throw Object.assign(new Error("Invalid month or year"), { status: 400 });
  return {
    month: m,
    year: y,
    start: `${y}-${String(m).padStart(2, "0")}-01`,
    end: `${y}-${String(m).padStart(2, "0")}-${new Date(Date.UTC(y, m, 0)).getUTCDate()}`,
  };
}

function validateEntry(kind, input, partial = false) {
  const name = ["borrow", "lend"].includes(kind) ? "personName" : "title";
  const data = {};
  if (!partial || input[name] !== undefined) {
    if (
      typeof input[name] !== "string" ||
      !input[name].trim() ||
      input[name].trim().length > 200
    )
      throw new Error(
        `${name === "title" ? "Title" : "Person name"} is required (max 200 characters)`,
      );
    data[name] = input[name].trim();
  }
  if (!partial || input.amount !== undefined) {
    const value = paise(input.amount);
    if (value <= 0) throw new Error("Amount must be greater than zero");
    data.amount = value / 100;
  }
  if (!partial || input.date !== undefined) {
    if (!validDate(input.date)) throw new Error("Enter a valid date");
    data.date = input.date;
  }
  if (name === "personName" && (!partial || input.reason !== undefined)) {
    if (input.reason != null && typeof input.reason !== "string")
      throw new Error("Reason must be text");
    data.reason = (input.reason || "").trim().slice(0, 1000);
  }
  if (input.category !== undefined && name === 'title') {
    if (typeof input.category !== 'string' || input.category.length > 200) throw new Error('Invalid category');
    data.category = input.category.trim();
  }
  if (input.dueDate !== undefined && name === 'personName') {
    if (input.dueDate !== null && !validDate(input.dueDate)) throw new Error('Invalid due date');
    data.dueDate = input.dueDate;
  }
  if (input.clientEntryId != null && !UUID.test(input.clientEntryId))
    throw new Error("Invalid clientEntryId");
  return data;
}

function monthlySummary({ month, year }, incomes, expenses, borrows, lends) {
  const sumPaise = rows => rows.reduce((total, row) => total + Math.round(Number(row.amount) * 100), 0);
  const income = sumPaise(incomes);
  const spending = sumPaise(expenses);
  const outstanding = sumPaise(lends.filter(row => !row.is_paid));
  return {
    month, year,
    income: income / 100,
    totalExpenses: spending / 100,
    totalLent: sumPaise(lends) / 100,
    totalBorrowing: sumPaise(borrows) / 100,
    remainingBalance: (income - spending - outstanding) / 100,
  };
}

module.exports = {
  monthlySummary,
  INDIA_ZONE,
  UUID,
  indiaDate,
  validDate,
  paise,
  monthRange,
  validateEntry,
};
