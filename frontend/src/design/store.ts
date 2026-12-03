import { createContext, useContext } from 'react'
import type { Goal, Group, MetricTotals, Tx, TxType } from './data'

export type Section =
  | 'dashboard'
  | 'search'
  | 'income'
  | 'history'
  | 'expenses'
  | 'borrowing'
  | 'lending'
  | 'goals'
  | 'analytics'
  | 'split'

export type User = { _id?: string; id?: string; name: string; email: string }

export type ActionRequest = {
  title: string; description: React.ReactNode; confirmLabel: string;
  onConfirm: () => Promise<boolean | void>; destructive?: boolean;
  successTitle?: string; successMessage?: string;
}

export type Store = {
  summary?: any
  daily?: any
  busy?: boolean
  loading: boolean
  refresh: () => Promise<void>
  join: (code: string) => Promise<boolean>
  user: User
  txs: Tx[]
  activityTxs: Tx[]
  totalsFor: (month: string) => MetricTotals
  pending: Tx[]
  freshId: string
  setTxs: (next: React.SetStateAction<Tx[]>) => Promise<boolean>
  month: string
  setMonth: (m: string) => void
  months: string[]
  goals: Goal[]
  setGoals: (next: React.SetStateAction<Goal[]>) => Promise<boolean>
  groups: Group[]
  setGroups: (next: React.SetStateAction<Group[]>) => Promise<boolean>
  theme: 'light' | 'dark'
  toggleTheme: () => void
  section: Section
  go: (s: Section) => void
  openQuickAdd: (type?: TxType, tx?: Tx, source?: HTMLElement) => void
  logout: () => void
  requestDelete: () => void
  requestAction: (action: ActionRequest) => void
  openMenu: () => void
}

export const StoreCtx = createContext<Store | null>(null)
export function useStore() {
  const s = useContext(StoreCtx)
  if (!s) throw new Error('useStore outside provider')
  return s
}
