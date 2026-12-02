import { nativeAvailable, nativeRequest } from './nativeBridge';
import axios from "axios";
import {
  addToOfflineQueue,
  canQueue,
  prepareFinancialRequest,
  getOfflineCache,
  setOfflineCache,
  currentOwner,
} from "./syncService";
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "/api",
  timeout: 60000,
  headers: { "Content-Type": "application/json" },
});
const response = (config, data, offline = false) => ({
  data,
  status: 200,
  statusText: "OK",
  headers: {},
  config,
  request: {},
  offline,
});
const offline = async (config) => {
  if (config.method === "get") {
    const cached = await getOfflineCache(config.url, config.params, config.owner);
    if (cached !== undefined) return response(config, cached, true);
  } else if (canQueue(config)) {
    addToOfflineQueue(config);
    const payload =
      typeof config.data === "string" ? JSON.parse(config.data) : config.data;
    return response(
      config,
      { ...payload, _id: `pending:${config.queueId}`, pending: true },
      true,
    );
  }
  throw new Error(
    "No connection. This action needs the server; please try again when online.",
  );
};
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  prepareFinancialRequest(config);
  if (nativeAvailable()) {
    config.adapter = async requestConfig => {
      const query = new URLSearchParams(requestConfig.params || {}).toString();
      const path = requestConfig.url + (query ? '?' + query : '');
      const data = typeof requestConfig.data === 'string' ? JSON.parse(requestConfig.data) : requestConfig.data;
      try {
        const result = await nativeRequest(path, (requestConfig.method || 'GET').toUpperCase(), data);
        if (path === '/auth/login' || path === '/auth/signup') {
          // The real bearer token stays in Android's secure session.
          const identity = btoa(JSON.stringify({ id: result._id, exp: 4102444800 }));
          return response(requestConfig, { ...result, token: 'native.' + identity + '.native' });
        }
        return response(requestConfig, result);
      } catch (error) {
        error.config = requestConfig;
        if (requestConfig.method === 'get' && !error.response?.status) return offline(requestConfig);
        throw error;
      }
    };
    return config;
  }
  if (!navigator.onLine) config.adapter = async () => offline(config);
  return config;
});
api.interceptors.response.use(
  async (result) => {
    if (!result.offline && result.config.owner === currentOwner()) {
      if (result.config.method === "get")
        await setOfflineCache(
          result.config.url,
          result.data,
          result.config.params,
          result.config.owner,
        );
      else window.dispatchEvent(new Event("finance-synced"));
    }
    return result;
  },
  (error) => {
    if (!nativeAvailable() && !error.response && error.config && !axios.isCancel(error)) {
      try {
        return Promise.resolve(offline(error.config));
      } catch (e) {
        return Promise.reject(e);
      }
    }
    if (
      error.response?.status === 401 &&
      error.config?.owner === currentOwner() &&
      !error.config?.url?.includes("/auth/login")
    ) {
      localStorage.removeItem("token");
      if (!["/login", "/signup"].includes(window.location.pathname))
        { if (nativeAvailable()) window.location.hash = "/login"; else window.location.href = "/login"; }
    }
    return Promise.reject(error);
  },
);
export const getGoogleAuthUrl = (source = "web") => {
  const base = (
    import.meta.env.VITE_API_URL || "http://localhost:5001"
  ).replace(/\/$/, "");
  return `${base.endsWith("/api") ? base : `${base}/api`}/auth/google?source=${source}`;
};
export default api;
