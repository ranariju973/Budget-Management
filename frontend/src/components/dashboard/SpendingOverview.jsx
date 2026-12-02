import { useMemo } from "react";
import { formatCurrency } from "../../utils/helpers";

export function useSpending(expenses, month, year) {
  return useMemo(() => {
    const days = Array(new Date(year, month, 0).getDate()).fill(0);
    const sums = new Map();
    for (const row of expenses || []) {
      const day = Number(row.date?.slice(8, 10));
      if (day >= 1 && day <= days.length) days[day - 1] += Number(row.amount);
      const name = row.title || "Other";
      sums.set(name, (sums.get(name) || 0) + Number(row.amount));
    }
    return {
      days,
      categories: [...sums].sort((a, b) => b[1] - a[1]).slice(0, 5),
    };
  }, [expenses, month, year]);
}

export function SpendingOverview({ days, total, onAnalytics }) {
  const max = Math.max(...days, 1);
  return (
    <section className="fk-card">
      <div className="finance-row">
        <h2>Spending overview</h2>
        <button onClick={onAnalytics}>Analytics ↗</button>
      </div>
      <strong className="fk-total">
        {total == null ? "—" : formatCurrency(total)}
      </strong>
      <div
        className="fk-bars"
        role="img"
        aria-label="Daily expenses this month"
      >
        {days.map((amount, i) => (
          <i
            key={i}
            title={`Day ${i + 1} · ${formatCurrency(amount)}`}
            style={{
              height: Math.max(3, (100 * amount) / max) + "%",
              opacity: amount ? 1 : 0.35,
            }}
          />
        ))}
      </div>
      <div className="finance-row fk-axis">
        <span>1</span>
        <span>{days.length}</span>
      </div>
    </section>
  );
}
export function TopCategories({ categories, onGoals }) {
  return (
    <section className="fk-card">
      <div className="finance-row">
        <h2>Top categories</h2>
        <button onClick={onGoals}>Goals ↗</button>
      </div>
      {categories.length ? (
        categories.map(([name, amount]) => (
          <div className="fk-category" key={name}>
            <div className="finance-row">
              <span>{name}</span>
              <strong>{formatCurrency(amount)}</strong>
            </div>
            <progress value={amount} max={categories[0][1] || 1} />
          </div>
        ))
      ) : (
        <p className="finance-muted">No expenses recorded this month.</p>
      )}
    </section>
  );
}
