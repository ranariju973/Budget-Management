import { useEffect, useState } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Wallet,
} from "lucide-react";
import { todayIndia } from "../../services/financeService";
import { formatCurrency } from "../../utils/helpers";
export default function BudgetBalanceCard({ balance, activity, period, onMidnight }) {
  const [side, setSide] = useState(0),
    [reduced, setReduced] = useState(false);
  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(q.matches);
    change();
    q.addEventListener("change", change);
    return () => q.removeEventListener("change", change);
  }, []);
  useEffect(() => {
    if (reduced) return;
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") setSide((s) => 1 - s);
    }, 4000);
    return () => clearInterval(timer);
  }, [reduced]);
  const [day, setDay] = useState(todayIndia);
  useEffect(() => {
    const timer = setTimeout(
      () => {
        setDay(todayIndia());
        if (document.visibilityState === "visible") onMidnight();
      },
      Date.parse(`${day}T00:00:00+05:30`) + 86400000 - Date.now() + 25,
    );
    const onResume = () => setDay(todayIndia());
    document.addEventListener("visibilitychange", onResume);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onResume);
    };
  }, [day, onMidnight]);
  const daily = [
    {
      label: "Today’s credits",
      amount: activity?.date === day ? activity.credits : 0,
      sign: "+",
      Icon: ArrowDownLeft,
      color: "credit",
    },
    {
      label: "Today’s debits",
      amount: activity?.date === day ? activity.debits : 0,
      sign: "−",
      Icon: ArrowUpRight,
      color: "debit",
    },
  ];
  return (
    <section className="balance-card">
      <div className="balance-brand">
        <span className="balance-logo"><Wallet size={19} /></span>
        <h2>Budget balance</h2>
      </div>
      <div className="balance-main">
        <div>
          <p className="balance-caption">{period}</p>
          <p className="balance-amount">{balance == null ? "—" : formatCurrency(balance)}</p>
        </div>
      </div>
      <div className="balance-footer">
        <span>Daily activity · IST</span>
        <div
          className={reduced ? "balance-daily-static" : "balance-daily-window"}
          aria-label={!activity ? "Daily activity unavailable" : `Today's credits ${formatCurrency(daily[0].amount)}; debits ${formatCurrency(daily[1].amount)}`}
        >
          <div
            className={reduced ? "" : "balance-daily-track"}
            style={reduced ? {} : { transform: `translateY(-${side * 32}px)` }}
          >
            {daily.map(({ label, amount, sign, Icon, color }) => (
              <div key={label} className={`balance-daily ${color}`}>
                <Icon size={16} />
                <span>{label}</span>
                <strong>
                  {sign}
                  {activity ? formatCurrency(amount) : "…"}
                </strong>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
