import { nativeAvailable, nativeRequest } from '../../services/nativeBridge';
import { useEffect, useState } from "react";
import {
  getOutboxStatus,
  processOfflineQueue,
  retryOutbox,
} from "../../services/syncService";
function WebOutboxStatus() {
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

function NativeOutboxStatus() {
  const [status, setStatus] = useState(null);
  useEffect(() => {
    let active = true;
    const refresh = () => nativeRequest('/native/status').then(data => { if(active) setStatus(data); }).catch(() => {});
    refresh(); window.addEventListener('finance-synced', refresh);
    return () => { active = false; window.removeEventListener('finance-synced', refresh); };
  }, []);
  const pending = status?.entries.filter(e => e.state !== 'synced') || [];
  if (!status || (status.online && !pending.length && !status.expired)) return null;
  return <section role="status" className="mb-3 rounded-2xl bg-card p-4 text-sm">
    {status.online ? 'Online' : 'Offline'} · {pending.length} pending or rejected entries
    {status.expired && <p>Sign in again to sync entries for this account.</p>}
    {pending.map(e => <p key={e.id}>{e.payload.title || e.payload.personName} · {e.state}{e.error ? ': ' + e.error : ''}</p>)}
    {!!pending.length && <button className="mt-2 underline" onClick={() => nativeRequest('/native/retry', 'POST').then(setStatus)}>Retry sync</button>}
  </section>;
}
export default function OutboxStatus() { return nativeAvailable() ? <NativeOutboxStatus /> : <WebOutboxStatus />; }
