import { requireNativeModule } from "expo";
export type EntryKind = "income" | "expense" | "borrow" | "lend";
export type Session = {
  userId: string;
  token: string;
  name: string;
  email: string;
  apiUrl: string;
};
export type QueueEntry = {
  id: string;
  kind: EntryKind;
  payload: {
    title?: string;
    personName?: string;
    amount: number;
    date: string;
  };
  state: "pending" | "synced" | "failed" | "conflict";
  error?: string;
};
export type NativeStatus = {
  syncing?: boolean;
  online: boolean;
  entries: QueueEntry[];
  expired: boolean;
  overlayAllowed: boolean;
  shakeEnabled: boolean;
  hasSensor: boolean;
};
export default requireNativeModule<{
  getSession(): Promise<string | null>;
  setSession(json: string): Promise<void>;
  logout(): Promise<void>;
  enqueueMutation(user: string, kind: EntryKind, method: string, target: string, payload: string): Promise<string>;
  resolve(id: string, keep: boolean, revision: string): Promise<void>;
  enqueue(user: string, kind: EntryKind, payload: string): Promise<string>;
  status(): Promise<string>;
  retry(): Promise<void>;
  sync(): Promise<void>;
  discard(id: string): Promise<void>;
  clearAccountData(): Promise<void>;
  openOverlaySettings(): void;
  setShake(enabled: boolean): void;
  protectScreens(): void;
  resume(): void;
}>("FinKartNative");
