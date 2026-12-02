import Loader from "../common/Loader";
import { useEffect, useState } from "react";
import { X, ArrowDownLeft, ArrowUpRight, Plus, Wallet } from "lucide-react";
import toast from "react-hot-toast";
import { saveEntry, todayIndia } from "../../services/financeService";
const labels = {
  income: "Income",
  expense: "Expense",
  borrow: "Borrow",
  lend: "Lend",
};
export default function QuickEntry({
  initialType = "expense",
  entry,
  onClose,
  onSaved,
}) {
  const [kind, setKind] = useState(initialType),
    [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    name: entry?.title || entry?.personName || "",
    amount: entry?.amount || "",
    date: entry?.date?.slice(0, 10) || todayIndia(),
    reason: entry?.reason || "",
  });
  const [requestId] = useState(() => crypto.randomUUID());
  const debt = kind === "borrow" || kind === "lend";
  useEffect(() => {
    const handler = (e) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [busy, onClose]);
  const save = async (e) => {
    e.preventDefault();
    if (
      !/^\d+(\.\d{1,2})?$/.test(String(form.amount)) ||
      Number(form.amount) <= 0
    )
      return toast.error("Enter a positive amount with up to two decimals");
    setBusy(true);
    try {
      const payload = {
        [debt ? "personName" : "title"]: form.name.trim(),
        amount: Number(form.amount),
        date: form.date,
        ...(debt ? { reason: form.reason } : {}),
        clientEntryId: requestId,
      };
      const res = await saveEntry(kind, payload, entry?._id);
      toast.success(
        res.data?.pending
          ? "Saved offline—sync pending"
          : `${labels[kind]} saved`,
      );
      onSaved?.();
      onClose();
    } catch (error) {
      toast.error(
        error.response?.data?.message ||
          "Could not save. Your form is still here.",
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="finance-modal-backdrop" onClick={() => !busy && onClose()}>
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-entry-title"
        className="finance-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="finance-row">
          <div>
            <h2 id="quick-entry-title">{entry ? "Edit entry" : "Quick add"}</h2>
          </div>
          <button
            aria-label="Close"
            className="finance-icon-button"
            onClick={onClose}
            disabled={busy}
          >
            <X size={20} />
          </button>
        </div>
        {!entry && (
          <div className="finance-type-grid">
            {Object.entries(labels).map(([value, label], i) => {
              const Icon = [ArrowDownLeft, ArrowUpRight, Plus, Wallet][i];
              return (
                <button
                  key={value}
                  className={value === kind ? "selected" : ""}
                  onClick={() => setKind(value)}
                >
                  <Icon size={18} />
                  {label}
                </button>
              );
            })}
          </div>
        )}
        <form onSubmit={save} className="finance-form">
          <label>
            {debt
              ? kind === "borrow"
                ? "Borrowed from"
                : "Lent to"
              : "What is it for?"}
            <input
              autoFocus
              required
              maxLength={200}
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder={
                debt
                  ? "Person’s name"
                  : kind === "income"
                    ? "Salary, freelance work…"
                    : "Lunch, groceries…"
              }
            />
          </label>
          <div className="finance-form-columns">
            <label>
              Amount (₹)
              <input
                required
                inputMode="decimal"
                type="number"
                min="0.01"
                step="0.01"
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="0.00"
              />
            </label>
            <label>
              Date
              <input
                required
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
              />
            </label>
          </div>
          {debt && (
            <label>
              Reason <span className="finance-muted">(optional)</span>
              <input
                maxLength={1000}
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="A note for later"
              />
            </label>
          )}
          <p className="finance-muted finance-small">
            {kind === "borrow"
              ? "Money you owe someone."
              : kind === "lend"
                ? "Money someone owes you."
                : "The entry date determines which month it appears in."}
          </p>
          <button className="finance-primary" disabled={busy}>
            {busy ? <Loader label="Saving entry" /> : `Save ${labels[kind].toLowerCase()}`}
          </button>
        </form>
      </section>
    </div>
  );
}
