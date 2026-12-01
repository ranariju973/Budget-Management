import { useCallback, useEffect, useRef, useState } from "react";
import { getDashboardData } from "../services/dashboardService";

export default function useLiveFinance(month, year, refreshKey) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const latest = useRef(0);

  const refresh = useCallback(async () => {
    const request = ++latest.current;
    try {
      const { data } = await getDashboardData(month, year);
      if (request !== latest.current) return;
      setResult({ month, year, data });
      setError("");
    } catch (e) {
      if (request === latest.current) {
        setError(e.response?.data?.message || "Could not refresh your dashboard.");
      }
    } finally {
      if (request === latest.current) setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    setLoading(true);
    refresh();
    const tick = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const interval = setInterval(tick, 30000);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    window.addEventListener("finance-synced", tick);
    return () => {
      latest.current++;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
      window.removeEventListener("finance-synced", tick);
    };
  }, [refresh, refreshKey]);

  const data = result?.month === month && result?.year === year ? result.data : null;
  return { data, error, loading, refresh };
}
