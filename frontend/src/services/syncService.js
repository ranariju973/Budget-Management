import axios from "axios";
import { readSnapshot, writeSnapshot, clearLedgerSnapshots } from "./ledgerCache";
const prefix = "finkart:v2:";
export const currentOwner = () => {
  try {
    const value = JSON.parse(
      atob(
        localStorage
          .getItem("token")
          .split(".")[1]
          .replace(/-/g, "+")
          .replace(/_/g, "/"),
      ),
    );
    return value.id || null;
  } catch {
    return null;
  }
};
const read = (key, fallback) => {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
};
const queueKey = (user) => `${prefix}${user}:queue`;
const cacheKey = (user) => `${prefix}${user}:cache`;
export const canQueue = (config) =>
  !!config.owner &&
  ((/^\/(income-entries|expenses|borrows|lends)$/.test(config.url) &&
    config.method === "post") ||
    (/^\/(income-entries|expenses|borrows|lends)\/(?:pending:)?[\da-f-]{36}$/.test(
      config.url,
    ) &&
      ["put", "delete"].includes(config.method)));
export function prepareFinancialRequest(config) {
  config.owner = currentOwner();
  if (
    config.method === "post" &&
    /^\/(income-entries|expenses|borrows|lends)$/.test(config.url)
  ) {
    const data =
      typeof config.data === "string"
        ? JSON.parse(config.data)
        : config.data || {};
    config.data = {
      ...data,
      clientEntryId: data.clientEntryId || crypto.randomUUID(),
    };
  }
  config.queueId ||= crypto.randomUUID();
  if (['put','delete'].includes(config.method) && canQueue(config)) {
    const data = typeof config.data === 'string' ? JSON.parse(config.data) : config.data || {};
    config.data = Number.isSafeInteger(data.baseRevision) ? { ...data, operationId: data.operationId || config.queueId } : data;
  }
  return config;
}
export const addToOfflineQueue = (config) => {
  if (!canQueue(config) || config.owner !== currentOwner())
    throw new Error(
      "This action requires an internet connection and the original account.",
    );
  const key = queueKey(config.owner),
    queue = read(key, []);
  if (!running && config.url.includes('/pending:')) {
    const createId = config.url.split('/pending:')[1];
    const create = queue.find(e => e.method === 'post' && e.data.clientEntryId === createId && e.state === 'pending');
    if(create) {
      if(config.method === 'delete') queue.splice(queue.indexOf(create),1);
      else { const patch=typeof config.data==='string'?JSON.parse(config.data):config.data; create.data={...create.data,...patch,clientEntryId:createId};delete create.data.operationId;delete create.data.baseRevision;delete create.data.__base; }
      localStorage.setItem(key,JSON.stringify(queue));window.dispatchEvent(new Event('outbox-changed'));queueMicrotask(processOfflineQueue);return;
    }
  }
  if(config.method !== 'post') {const payload=typeof config.data==='string'?JSON.parse(config.data):config.data||{};config.data={...payload,operationId:payload.operationId||config.queueId};}
  const previous = [...queue].reverse().find(e => e.url === config.url);
  if (previous && config.method !== 'post') config.data = {...(typeof config.data === 'string' ? JSON.parse(config.data) : config.data), __after:previous.id};
  if (!queue.some((item) => item.id === config.queueId))
    queue.push({
      id: config.queueId,
      owner: config.owner,
      url: config.url,
      method: config.method,
      data:
        typeof config.data === "string" ? JSON.parse(config.data) : config.data,
      state: "pending",
      createdAt: new Date().toISOString(),
    });
  localStorage.setItem(key, JSON.stringify(queue));
  window.dispatchEvent(new Event("outbox-changed"));
  queueMicrotask(processOfflineQueue);
};
const cacheId = (url, params) =>
  JSON.stringify(["/transactions", "/dashboard", "/summary"].includes(url)
    ? ["manual-finance", url, params || {}] : [url, params || {}]);
export async function getOfflineCache(url, params, owner = currentOwner()) {
  if (!owner) return;
  const key = cacheId(url, params);
  try {
    const cached = await readSnapshot(owner, key);
    if (cached !== undefined) return cached;
  } catch {
    // Fall back to the previous cache when IndexedDB is unavailable.
  }
  return read(cacheKey(owner), {})[key];
}

export async function setOfflineCache(url, data, params, owner = currentOwner()) {
  if (!owner) return;
  const key = cacheId(url, params);
  try {
    await writeSnapshot(owner, key, data);
  } catch {
    const fallbackKey = cacheKey(owner);
    try { localStorage.setItem(fallbackKey, JSON.stringify({ ...read(fallbackKey, {}), [key]: data })); }
    catch { /* A full offline cache must not prevent server reads. */ }
  }
}

export async function clearOfflineCache(owner) {
  if (!owner) return;
  localStorage.removeItem(cacheKey(owner));
  await clearLedgerSnapshots(owner).catch(() => {});
}
export const getOutboxStatus = () => ({
  entries: currentOwner() ? read(queueKey(currentOwner()), []) : [],
  lastSynced: read(`${prefix}${currentOwner()}:lastSynced`, null),
  legacyCount: read("offline_request_queue", []).length,
});
export const retryOutbox = () => {
  const user = currentOwner();
  if (!user) return;
  localStorage.setItem(
    queueKey(user),
    JSON.stringify(
      read(queueKey(user), []).map((e) => ({
        ...e,
        state: e.state === "conflict" ? "conflict" : "pending",
        error: e.state === "conflict" ? e.error : null,
      })),
    ),
  );
  return processOfflineQueue();
};
export let running = false;
export function resolveOutbox(id, keep, revision) {
  const key = queueKey(currentOwner());
  const entries = read(key, []), current = entries.find(e => e.id === id)?.current;
  localStorage.setItem(key, JSON.stringify(entries.flatMap(e => {
    if(e.id===id) {const data={...e.data,operationId:crypto.randomUUID(),baseRevision:revision};delete data.__after;return keep ? [{...e,state:'pending',error:null,data}] : [];}
    if(!keep && e.data?.__after===id) {
      const data={...e.data,baseRevision:current?.revision};delete data.__after;
      return [{...e,data,state:current?'pending':'failed',error:current?null:'Cloud entry was deleted. Keep the cloud version to discard this saved change.'}];
    }
    return [e];
  })));
  window.dispatchEvent(new Event('outbox-changed'));
  return processOfflineQueue();
}
async function sync() {
  if (running || !navigator.onLine) return;
  const owner = currentOwner(),
    token = localStorage.getItem("token");
  if (!owner || !token) return;
  running = true;
  window.dispatchEvent(new Event("outbox-changed"));
  try {
    const key = queueKey(owner),
      syncApi = axios.create({
        baseURL: import.meta.env.VITE_API_URL || "/api",
        timeout: 60000,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      });
    const blocked = new Set(read(key, []).filter(e => e.state !== "pending").map(e => e.url));
    for (const original of read(key, []).filter((e) => e.state === "pending")) {
      const req = read(key, []).find(e => e.id === original.id);
      if (!req) continue;
      if (owner !== currentOwner() || token !== localStorage.getItem("token"))
        break;
      if (blocked.has(req.url)) continue;
      try {
        const receiptsKey = `${prefix}${owner}:receipts`;
        const receipts = read(receiptsKey, {});
        if (req.data?.__after) {
          const prior = receipts[req.data.__after];
          if(!prior) continue;
          req.data.baseRevision = prior.revision;
        }
        const result = await syncApi({ url: req.url, method: req.method, data: req.data });
        localStorage.setItem(`${prefix}${owner}:lastSynced`, JSON.stringify(Date.now()));
        localStorage.setItem(receiptsKey, JSON.stringify({...receipts,[req.id]:result.data}));
        if(req.method === 'post') {
          const temporary = 'pending:' + req.data.clientEntryId;
          localStorage.setItem(key, JSON.stringify(read(key, []).map(e => e.url.endsWith('/'+temporary) ? {...e, url:e.url.replace(temporary,result.data._id), data:{...e.data, baseRevision:result.data.revision}} : e)));
        }
        localStorage.setItem(
          key,
          JSON.stringify(read(key, []).filter((e) => e.id !== req.id)),
        );
        window.dispatchEvent(new Event("finance-synced"));
      } catch (error) {
        blocked.add(req.url);
        if (
          !error.response ||
          error.response.status >= 500 ||
          [401, 429].includes(error.response.status)
        )
          break;
        localStorage.setItem(
          key,
          JSON.stringify(
            read(key, []).map((e) =>
              e.id === req.id
                ? {
                    ...e,
                    state: error.response.status === 409 ? "conflict" : "failed",
                    current: error.response.data?.current,
                    error:
                      error.response.data?.message ||
                      "Server rejected this entry",
                  }
                : e,
            ),
          ),
        );
      }
    }
  } finally {
    running = false;
    window.dispatchEvent(new Event("outbox-changed"));
  }
}
export const processOfflineQueue = () =>
  navigator.locks
    ? navigator.locks.request("finkart-sync", { ifAvailable: true }, (lock) =>
        lock ? sync() : undefined,
      )
    : sync();
