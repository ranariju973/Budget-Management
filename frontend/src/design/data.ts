import { todayIndia } from '../services/financeService'
import {
  ShoppingCart,
  Shirt,
  Coffee,
  Dumbbell,
  HeartPulse,
  Bus,
  Zap,
  Clapperboard,
  House,
  Briefcase,
  Laptop,
  RotateCcw,
  Gift,
  Wallet,
  type LucideIcon,
} from 'lucide-react'

export const CURRENCY = '₹'

export type TxType = 'income' | 'expense' | 'borrowed' | 'lent'
export type Tx = {
  id: string
  revision?: number
  revisionBase?: Tx
  deleted?: boolean
  recordId?: string
  type: TxType
  title: string
  category: string
  amount: number
  date: string
  person?: string
  status?: 'pending' | 'repaid'
  due?: string
  paidDate?: string
  repayment?: boolean
}
export type MetricTotals = { income: number; expense: number; borrowed: number; lent: number; remainingBalance: number }
export type Goal = { category: string; limit: number }
export type GroupExpense = { id: string; title: string; amount: number; paidBy: string; date: string }
export type Settlement = { from: string; to: string; amount: number; date: string }
export type Group = {
  id: string
  name: string
  code: string
  members: string[]
  expenses: GroupExpense[]
  settlements: Settlement[]
  settled?: boolean
}

type CatMeta = { name: string; icon: LucideIcon; color: string }
export const EXPENSE_CATEGORIES: CatMeta[] = [
  { name: 'Groceries', icon: ShoppingCart, color: '#ea580c' },
  { name: 'Clothes & Shoes', icon: Shirt, color: '#b91c1c' },
  { name: 'Cafes & Restaurants', icon: Coffee, color: '#f59e0b' },
  { name: 'Sport', icon: Dumbbell, color: '#7c2d12' },
  { name: 'Health', icon: HeartPulse, color: '#e11d48' },
  { name: 'Travel', icon: Bus, color: '#fb923c' },
  { name: 'Bills', icon: Zap, color: '#9a3412' },
  { name: 'Entertainment', icon: Clapperboard, color: '#dc2626' },
  { name: 'Rent', icon: House, color: '#450a0a' },
]
export const INCOME_CATEGORIES: CatMeta[] = [
  { name: 'Salary', icon: Briefcase, color: '#15803d' },
  { name: 'Freelance', icon: Laptop, color: '#16a34a' },
  { name: 'Refund', icon: RotateCcw, color: '#22c55e' },
  { name: 'Gift', icon: Gift, color: '#4ade80' },
]
export function categoryMeta(name: string): CatMeta {
  return (
    [...EXPENSE_CATEGORIES, ...INCOME_CATEGORIES].find((c) => c.name === name) ?? {
      name,
      icon: Wallet,
      color: '#ea580c',
    }
  )
}

/* ---------- date helpers ---------- */
export const pad = (n: number) => String(n).padStart(2, '0')
export function monthKey(d: Date | string) {
  if (typeof d === 'string' && /^\d{4}-\d{2}/.test(d)) return d.slice(0, 7)
  const x = typeof d === 'string' ? new Date(d) : d
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}`
}
export function monthLabel(key: string, style: 'long' | 'short' = 'long') {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: style, year: 'numeric' })
}
export function shiftMonth(key: string, delta: number) {
  const [y, m] = key.split('-').map(Number)
  return monthKey(new Date(y, m - 1 + delta, 1))
}
export function recentMonths(n = 6) {
  const cur = monthKey(new Date())
  return Array.from({ length: n }, (_, i) => shiftMonth(cur, i - n + 1))
}
export function daysInMonth(key: string) {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m, 0).getDate()
}
export function toInputDate(d: Date | string) {
  const x = typeof d === 'string' ? new Date(d) : d
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}
export function fmtWhen(iso: string) {
  const d = new Date(iso)
  const t = d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
  const today = new Date()
  const y = new Date()
  y.setDate(today.getDate() - 1)
  if (d.toDateString() === today.toDateString()) return `Today, ${t}`
  if (d.toDateString() === y.toDateString()) return `Yesterday, ${t}`
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${t}`
}
export const fmtDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })

/* ---------- money helpers ---------- */
export const fmt = (n: number) =>
  n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
export const isCredit = (t: TxType) => t === 'income' || t === 'borrowed'
export function pctChange(cur: number, prev: number) {
  if (!prev) return cur ? 100 : 0
  return ((cur - prev) / prev) * 100
}
export function monthTotals(txs: Tx[], key: string) {
  const r = { income: 0, expense: 0, borrowed: 0, lent: 0 }
  for (const t of txs) if (monthKey(t.date) === key) r[t.type] += t.amount
  return r
}
export function dailySeries(txs: Tx[], key: string, type: TxType, cutToday = false) {
  const [y, m] = key.split('-').map(Number)
  let days = daysInMonth(key)
  if (cutToday && key === todayIndia().slice(0,7)) days = Number(todayIndia().slice(8))
  const vals = Array(days).fill(0)
  for (const t of txs)
    if (t.type === type && monthKey(t.date) === key) vals[Number(t.date.slice(8,10)) - 1] += t.amount
  return vals.map((value, i) => ({
    date: `${key}-${String(i+1).padStart(2,'0')}`,
    label: String(i + 1),
    value,
    tip: new Date(y, m - 1, i + 1).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
  }))
}
export function categoryTotals(txs: Tx[], key: string, type: TxType = 'expense') {
  const map = new Map<string, number>()
  for (const t of txs)
    if (t.type === type && monthKey(t.date) === key) map.set(t.category, (map.get(t.category) ?? 0) + t.amount)
  return [...map.entries()].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value)
}

/* ---------- split helpers ---------- */
export function groupBalances(g: Group) {
  const net: Record<string, number> = Object.fromEntries(g.members.map((m) => [m, 0]))
  if (g.settled) return net
  for (const e of g.expenses) {
    const share = e.amount / g.members.length
    net[e.paidBy] = (net[e.paidBy] ?? 0) + e.amount
    for (const m of g.members) net[m] -= share
  }
  for (const s of g.settlements) {
    net[s.from] += s.amount
    net[s.to] -= s.amount
  }
  return net
}
export function settleSuggestions(net: Record<string, number>) {
  const debt = Object.entries(net).filter(([, v]) => v < -0.01).map(([n, v]) => ({ n, v: -v }))
  const cred = Object.entries(net).filter(([, v]) => v > 0.01).map(([n, v]) => ({ n, v }))
  const out: { from: string; to: string; amount: number }[] = []
  let i = 0
  let j = 0
  while (i < debt.length && j < cred.length) {
    const amt = Math.min(debt[i].v, cred[j].v)
    out.push({ from: debt[i].n, to: cred[j].n, amount: Math.round(amt * 100) / 100 })
    debt[i].v -= amt
    cred[j].v -= amt
    if (debt[i].v < 0.01) i++
    if (cred[j].v < 0.01) j++
  }
  return out
}


export const newId = () => crypto.randomUUID()
