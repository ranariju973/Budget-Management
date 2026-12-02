import Loader from "../common/Loader";
import { useEffect, useState, useCallback, useRef } from "react";
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, ListFilter } from "lucide-react";
import { getTransactions } from "../../services/financeService";
import { formatCurrency, formatDate } from "../../utils/helpers";
const friendly = value => value.replaceAll("_", " ");

export default function TransactionHistory({
  month,
  year,
  refreshKey,
  onViewAll,
}) {
  const [filters, setFilters] = useState({
      type: "all",
      from: "",
      to: "",
    }),
    [page, setPage] = useState(1),
    [result, setResult] = useState(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  const latest = useRef(0);
  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const r = await getTransactions({
        month,
        year,
        ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)),
        page,
        limit: onViewAll ? 6 : 15,
      });
      if (request !== latest.current) return;
      setResult(r.data);
      setError("");
    } catch (e) {
      if (request === latest.current) setError(e.response?.data?.message || "Could not load transactions");
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [month, year, filters, page, onViewAll]);
  useEffect(() => {
    setLoading(true);
    setResult(null);
    refresh();
    const tick = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const timer = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("finance-synced", tick);
    return () => {
      latest.current++;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("finance-synced", tick);
    };
  }, [refresh, refreshKey]);
  useEffect(() => setPage(1), [month, year]);
  const filter = (key, value) => {
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  return (
    <section className="finance-history finance-panel">
      <div className="finance-row history-heading">
        <div>
          <h2>{onViewAll ? "Recent transactions" : "Transaction history"}</h2>
        </div>
        {onViewAll ? <button className="finance-secondary" onClick={onViewAll}>View all</button> : <ListFilter size={19} className="finance-muted" />}
      </div>
      {!onViewAll && <div className="history-filters">
        <select
          aria-label="Transaction type"
          value={filters.type}
          onChange={(e) => filter("type", e.target.value)}
        >
          {[
            "all",
            "income",
            "expense",
            "borrow",
            "lend",
            "borrow_repayment",
            "lend_repayment",
          ].map((t) => (
            <option key={t} value={t}>
              {t === "all" ? "All types" : friendly(t)}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="From date"
          value={filters.from}
          onChange={(e) => filter("from", e.target.value)}
        />
        <input
          type="date"
          aria-label="To date"
          value={filters.to}
          onChange={(e) => filter("to", e.target.value)}
        />
      </div>}
      {error ? (
        <div className="finance-empty">
          <p>{error}</p>
          <button className="finance-secondary" onClick={refresh}>
            Retry
          </button>
        </div>
      ) : loading && !result ? (
        <div className="finance-empty"><Loader variant="skeleton" label="Loading transactions"/></div>
      ) : !result?.results?.length ? (
        <div className="finance-empty">
          <span className="empty-orbit">
            <ArrowDownLeft size={28} />
          </span>
          <p>No transactions for this period and these filters.</p>
        </div>
      ) : (
        <div className="history-list">
          {result.results.map((t) => (
            <div className="history-item" key={t.id}>
              <span className={`history-direction ${t.direction}`}>
                {t.direction === "credit" ? (
                  <ArrowDownLeft size={18} />
                ) : (
                  <ArrowUpRight size={18} />
                )}
              </span>
              <div className="history-description">
                <strong>{t.title}</strong>
                <p>
                  {formatDate(t.date)} <span>·</span>{" "}
                  <span className="capitalize">{friendly(t.type)}</span>
                  <span className="history-source">
                    {t.source === "legacy" ? "Legacy income" : "Manual"}
                  </span>
                </p>
              </div>
              <div className="history-value">
                <strong className={t.direction}>
                  {t.direction === "credit" ? "+" : "−"}
                  {formatCurrency(t.amount)}
                </strong>
              </div>
            </div>
          ))}
        </div>
      )}
      {!onViewAll && result?.pagination?.total > 0 && (
        <div className="history-pagination">
          <span>{result.pagination.total} {result.pagination.total === 1 ? "transaction" : "transactions"}</span>
          <div>
            <button
              aria-label="Previous page"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
            >
              <ChevronLeft size={18} />
            </button>
            <span>
              {page} / {Math.max(1, result.pagination.totalPages)}
            </span>
            <button
              aria-label="Next page"
              disabled={page >= result.pagination.totalPages}
              onClick={() => setPage((p) => p + 1)}
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
