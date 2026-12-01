import { useEffect, useState } from "react";
import {
  getOutboxStatus,
  processOfflineQueue,
  retryOutbox,
} from "../../services/syncService";
export default function OutboxStatus() {
  const [status, setStatus] = useState(getOutboxStatus),
    [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const refresh = () => {
      setStatus(getOutboxStatus());
      setOnline(navigator.onLine);
    };
    window.addEventListener("outbox-changed", refresh);
    window.addEventListener("online", refresh);
    window.addEventListener("offline", refresh);
    processOfflineQueue();
    const timer = setInterval(processOfflineQueue, 30000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("outbox-changed", refresh);
      window.removeEventListener("online", refresh);
      window.removeEventListener("offline", refresh);
    };
  }, []);
  if (online && !status.entries.length && !status.legacyCount) return null;
  return (
    <section role="status" className="finance-notice">
      <p>
        {online ? "Online" : "Offline"} · {status.entries.length} pending or
        rejected entries
      </p>
      {status.entries
        .filter((e) => e.state === "failed")
        .map((e) => (
          <p key={e.id}>{e.error}</p>
        ))}
      {status.legacyCount > 0 && (
        <p>
          {status.legacyCount} entries from the previous offline queue are
          preserved. Sync them in the old app before replacing it; they have no
          recorded account owner and cannot be uploaded automatically.
        </p>
      )}
      {status.entries.length > 0 && (
        <button className="finance-secondary" onClick={retryOutbox}>
          Retry sync
        </button>
      )}
    </section>
  );
}
