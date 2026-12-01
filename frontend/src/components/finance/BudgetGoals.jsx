import { useEffect, useState, useCallback } from "react";
import api from "../../services/api";
import { formatCurrency } from "../../utils/helpers";
import toast from "react-hot-toast";
export default function BudgetGoals({ month, year }) {
  const [goals, setGoals] = useState([]),
    [category, setCategory] = useState(""),
    [limit, setLimit] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const load = useCallback(
    () =>
      api
        .get("/budget-goals", { params: { month, year } })
        .then((r) => {
          setGoals(r.data);
          setError("");
        })
        .catch((e) => setError(e.message)),
    [month, year],
  );
  useEffect(() => {
    load();
  }, [load]);
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api.post("/budget-goals", {
        category: category.trim(),
        limit: Number(limit),
        month,
        year,
      });
      setCategory("");
      setLimit("");
      await load();
      toast.success("Budget goal saved");
    } catch (e) {
      toast.error(e.response?.data?.message || "Could not save goal");
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="finance-panel">
      <h2>Budget goals</h2>
      <p className="finance-muted">
        Set a monthly limit for a category. Categories match your expense
        titles.
      </p>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={save} className="finance-form">
        <label>
          Category
          <input
            required
            maxLength={200}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          />
        </label>
        <label>
          Monthly limit (₹)
          <input
            required
            type="number"
            min="0.01"
            step="0.01"
            value={limit}
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>
        <button className="finance-primary" disabled={busy}>
          Save goal
        </button>
      </form>
      {goals.map((g) => (
        <article className="finance-panel" key={g._id}>
          <div className="finance-row">
            <strong>{g.category}</strong>
            <span className={g.exceeded ? "finance-error" : ""}>
              {formatCurrency(g.spent)} / {formatCurrency(g.limit)}
            </span>
          </div>
          <progress
            aria-label={`${g.category} spending`}
            value={Math.min(g.percentage, 100)}
            max="100"
          />
          <div className="finance-row">
            <button
              className="finance-secondary"
              onClick={() => {
                setCategory(g.category);
                setLimit(g.limit);
              }}
            >
              Edit
            </button>
            <button
              className="finance-secondary"
              onClick={async () => {
                if (!confirm("Delete this budget goal?")) return;
                try {
                  await api.delete(`/budget-goals/${g._id}`);
                  await load();
                } catch {
                  toast.error("Could not delete goal");
                }
              }}
            >
              Delete
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
