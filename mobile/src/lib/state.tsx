import { useFocusEffect } from "expo-router";
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
} from "react";
import { AppState, useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Native, { Session, NativeStatus } from "./native";

export const API_URL = (
  process.env.EXPO_PUBLIC_API_URL || "https://backend-b9e9.onrender.com/api"
).replace(/\/$/, "");
export const today = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
export const money = (value: unknown) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { maximumFractionDigits: 2, minimumFractionDigits: 2 })}`;
export const paths = {
  income: "/income-entries",
  expense: "/expenses",
  borrow: "/borrows",
  lend: "/lends",
};
export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
export async function request(
  path: string,
  token?: string,
  method = "GET",
  body?: unknown,
) {
  const response = await fetch(API_URL + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(60000),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok)
    throw new ApiError(
      data.message || `Request failed (${response.status})`,
      response.status,
    );
  return data;
}
type Theme = "system" | "light" | "dark";
const Context = createContext<any>(null);
export function AppProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null),
    [ready, setReady] = useState(false);
  const [status, setStatus] = useState<NativeStatus | null>(null),
    [revision, setRevision] = useState(0),
    [theme, setTheme] = useState<Theme>("system");
  const system = useColorScheme();
  const dark = theme === "dark" || (theme === "system" && system === "dark");
  const refresh = useCallback(async () => {
    setStatus(JSON.parse(await Native.status()));
    setRevision((n) => n + 1);
  }, []);
  useEffect(() => {
    Promise.all([Native.getSession(), AsyncStorage.getItem("theme")])
      .then(([s, t]) => {
        if (s) setSession(JSON.parse(s));
        if (t) setTheme(t as Theme);
      })
      .finally(() => setReady(true));
  }, []);
  useEffect(() => {
    if (!ready) return;
    const resume = () => {
      try {
        Native.resume();
      } catch {
        /* Permission revocation is shown in Profile. */
      }
      refresh();
    };
    resume();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") resume();
    });
    const timer = setInterval(() => {
      if (AppState.currentState === "active") refresh();
    }, 30000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [ready, session?.userId, refresh]);
  const signIn = async (token: string) => {
    const me = await request("/auth/me", token);
    const next = {
      userId: me._id,
      name: me.name,
      email: me.email,
      token,
      apiUrl: API_URL,
    };
    await Native.setSession(JSON.stringify(next));
    setSession(next);
    await refresh();
  };
  const logout = async () => {
    await Native.logout();
    setSession(null);
    setStatus(null);
  };
  const api = useCallback(
    async (path: string, method = "GET", body?: unknown) => {
      if (!session) throw new Error("Sign in first");
      try {
        const result = await request(path, session.token, method, body);
        if (method !== "GET") await refresh();
        return result;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) {
          await Native.logout();
          setSession(null);
        }
        throw e;
      }
    },
    [session, refresh],
  );
  const changeTheme = (value: Theme) => {
    setTheme(value);
    AsyncStorage.setItem("theme", value);
  };
  return (
    <Context.Provider
      value={{
        session,
        ready,
        status,
        revision,
        refresh,
        signIn,
        logout,
        api,
        theme,
        changeTheme,
        dark,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export const useApp = () => useContext(Context);
export function useResource(path: string | null) {
  const { api, revision, session } = useApp();
  const resourceKey = session?.userId + ":" + path;
  const [result, setResult] = useState<{ key: string; revision: number; data: any } | null>(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true);
  useFocusEffect(useCallback(() => {
    if (!path) return;
    let active = true;
    setLoading(true);
    api(path)
      .then((value: any) => {
        if (active) {
          setResult({ key: resourceKey, revision, data: value });
          setError("");
        }
      })
      .catch((e: Error) => {
        if (active) setError(e.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path, revision, api, resourceKey]));
  return { data: result?.key === resourceKey ? result.data : null, error, loading: loading || (!error && result?.revision !== revision) };
}
