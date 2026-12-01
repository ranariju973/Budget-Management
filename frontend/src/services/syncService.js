import axios from "axios";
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
    (/^\/(income-entries|expenses|borrows|lends)\/[\da-f-]{36}$/.test(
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
  return config;
}
export const addToOfflineQueue = (config) => {
  if (!canQueue(config) || config.owner !== currentOwner())
    throw new Error(
      "This action requires an internet connection and the original account.",
    );
  const key = queueKey(config.owner),
    queue = read(key, []);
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
};
const cacheId = (url, params) =>
  JSON.stringify(["/transactions", "/dashboard", "/summary"].includes(url)
    ? ["manual-finance", url, params || {}] : [url, params || {}]);
export const getOfflineCache = (url, params, owner = currentOwner()) =>
  owner ? read(cacheKey(owner), {})[cacheId(url, params)] : undefined;
export const setOfflineCache = (url, data, params, owner = currentOwner()) => {
  if (!owner) return;
  const key = cacheKey(owner),
    cache = read(key, {});
  cache[cacheId(url, params)] = data;
  try {
    localStorage.setItem(key, JSON.stringify(cache));
  } catch {
    /* Full cache must not prevent server reads. */
  }
};
export const updateOfflineCacheOptimistically = () => {};
export const getOutboxStatus = () => ({
  entries: currentOwner() ? read(queueKey(currentOwner()), []) : [],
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
        state: "pending",
        error: null,
      })),
    ),
  );
  return processOfflineQueue();
};
let running = false;
async function sync() {
  if (running || !navigator.onLine) return;
  const owner = currentOwner(),
    token = localStorage.getItem("token");
  if (!owner || !token) return;
  running = true;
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
    for (const req of read(key, []).filter((e) => e.state === "pending")) {
      if (owner !== currentOwner() || token !== localStorage.getItem("token"))
        break;
      try {
        await syncApi({ url: req.url, method: req.method, data: req.data });
        localStorage.setItem(
          key,
          JSON.stringify(read(key, []).filter((e) => e.id !== req.id)),
        );
        window.dispatchEvent(new Event("finance-synced"));
      } catch (error) {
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
                    state: "failed",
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
