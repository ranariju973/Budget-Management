import { nativeAvailable, nativeRequest } from '../../services/nativeBridge'
import useFinanceStore from '../useFinanceStore'
import toast from 'react-hot-toast'
import { useAuth } from '../../context/AuthContext'
import OutboxStatus from '../../components/finance/OutboxStatus'
import Loader from '../../components/common/Loader'
import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Capacitor } from '@capacitor/core'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChartPie,
  CreditCard,
  Download,
  HandCoins,
  Handshake,
  History as HistoryIcon,
  LogOut,
  Moon,
  Plus,
  Search as SearchIcon,
  Sun,
  Target,
  Trash2,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { monthKey, recentMonths, type Tx, type TxType } from '../data'
import { StoreCtx, useStore, type Section, type Store, type User } from '../store'
import { Avatar, Card, Logo, Modal, PrimaryBtn, TransactionSkeleton, cx } from './ui'
import Dashboard from './sections/Dashboard'
import Search from './sections/Search'
import Ledger from './sections/Ledger'
import History from './sections/History'
import Debts from './sections/Debts'
import Goals from './sections/Goals'
import Split from './sections/Split'

const Analytics = lazy(() => import('./sections/Analytics'))
const loadQuickAdd = () => import('./QuickAdd')
const QuickAdd = lazy(loadQuickAdd)

const NAV: { id: Section; label: string; icon: LucideIcon; mobile?: string }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: CreditCard, mobile: 'Home' },
  { id: 'search', label: 'Search', icon: SearchIcon, mobile: 'Search' },
  { id: 'income', label: 'Income', icon: ArrowDownLeft },
  { id: 'history', label: 'History', icon: HistoryIcon },
  { id: 'expenses', label: 'Expenses', icon: ArrowUpRight, mobile: 'Expenses' },
  { id: 'borrowing', label: 'Borrowing', icon: HandCoins, mobile: 'Borrow' },
  { id: 'lending', label: 'Lending', icon: Handshake, mobile: 'Lend' },
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'analytics', label: 'Analytics', icon: ChartPie },
  { id: 'split', label: 'Split', icon: Users, mobile: 'Split' },
]

export default function Shell({
  user,
  theme,
  toggleTheme,
  onLogout,
  initialSection = 'dashboard',
  joinCode,
}: {
  user: User
  theme: 'light' | 'dark'
  toggleTheme: () => void
  onLogout: () => void
  initialSection?: Section
  joinCode?: string
}) {
  const [month, setMonth] = useState(monthKey(new Date()))
  const [section, setSection] = useState<Section>(initialSection)
  const live = useFinanceStore(user, month, section)
  const { deleteAccount } = useAuth()
  const months = [...new Set([...recentMonths(24), ...live.availableMonths, month])].sort()
  useEffect(() => {
    // Quick Add is needed even if the connection drops after opening the app.
    loadQuickAdd().catch(() => {})
  }, [])
  const [quick, setQuick] = useState<{ type: TxType; tx?: Tx; source?: HTMLElement } | null>(null)
  const [hasOpenedQuick, setHasOpenedQuick] = useState(false)
  const [menu, setMenu] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const go = useCallback((s: Section) => {
    setSection(s)
    setMenu(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [])

  const store: Store = {
    ...live,
    user,
    month,
    setMonth,
    months,
    theme,
    toggleTheme,
    section,
    go,
    openQuickAdd: (type = 'expense', tx, source) => {
      if (live.saving) { toast('Wait for the current entry to save.'); return }
      setHasOpenedQuick(true)
      setQuick({ type, tx, source })
    },
    logout: onLogout,
    requestDelete: () => setConfirmDelete(true),
    openMenu: () => setMenu(true),
  }

  const needsPlaceholder = live.loading && !['dashboard', 'history', 'income', 'expenses'].includes(section)
  const view = {
    dashboard: <Dashboard />,
    search: <Search />,
    income: <Ledger kind="income" />,
    history: <History />,
    expenses: <Ledger kind="expense" />,
    borrowing: <Debts kind="borrowed" />,
    lending: <Debts kind="lent" />,
    goals: <Goals />,
    analytics: <Analytics />,
    split: <Split joinCode={joinCode} />,
  }[section]

  return (
    <StoreCtx.Provider value={store}>
      <div className="min-h-screen bg-page text-ink">
        <Sidebar onNavigate={go} />
        <main className="pb-[calc(8rem+var(--safe-bottom))] lg:py-3 lg:pb-6 lg:pl-[288px] lg:pr-3">
          <div key={section} className="animate-fade mx-auto max-w-[1440px]">
            <OutboxStatus />
            {live.error && <div role="alert" className="rounded-2xl bg-card p-4 text-debit">{live.error}<button onClick={live.refresh} className="ml-3 underline">Retry</button></div>}
            {live.saving && <div className="pointer-events-none fixed right-4 top-[calc(1rem+var(--safe-top))] z-50 rounded-full border border-line bg-card px-4 py-2 shadow-md"><Loader variant="dots" label="Saving entry" /></div>}
            {live.busy && <div className="fixed inset-0 z-50 grid place-items-center bg-black/20"><Loader variant="dots" label="Saving" /></div>}
            <Suspense fallback={<div className="grid min-h-64 place-items-center"><Loader variant="skeleton" label="Loading section" /></div>}>{needsPlaceholder ? <Card className="mx-3"><TransactionSkeleton /></Card> : view}</Suspense>
          </div>
        </main>
        <MobileNav section={section} go={go} />
        <Suspense fallback={<div className="fixed inset-0 z-50 grid place-items-center bg-black/20"><Loader label="Opening Quick Add" /></div>}>
          {hasOpenedQuick && <QuickAdd state={quick} onClose={() => setQuick(null)} />}
        </Suspense>

        {menu && (
          <div className="animate-fade fixed inset-0 z-40 bg-ember-950/45 backdrop-blur-sm lg:hidden" onClick={() => setMenu(false)}>
            <div className="animate-rise absolute inset-x-2 top-[calc(0.5rem+var(--safe-top))] max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1rem)] overflow-y-auto rounded-[30px] bg-card p-5" onClick={(e) => e.stopPropagation()}>
              <div className="mb-3 flex justify-end">
                <button onClick={() => setMenu(false)} aria-label="Close menu" className="grid size-10 place-items-center rounded-full bg-soft">
                  <X className="size-4" />
                </button>
              </div>
              <SidebarBody onNavigate={go} />
            </div>
          </div>
        )}

        <Modal open={confirmDelete} onClose={() => setConfirmDelete(false)} title="Delete account?" width="max-w-md">
          <p className="text-[15px] text-muted">
            This permanently removes your profile, transactions and goals. Shared group records remain available to other members. This can't be undone.
          </p>
          <div className="mt-6 flex gap-2">
            <button onClick={() => setConfirmDelete(false)} className="flex-1 rounded-full bg-soft py-3 font-medium">
              Cancel
            </button>
            <PrimaryBtn onClick={deleteAccount} className="flex-1 !bg-debit !text-white">
              Delete account
            </PrimaryBtn>
          </div>
        </Modal>
      </div>
    </StoreCtx.Provider>
  )
}

function Sidebar({ onNavigate }: { onNavigate: (s: Section) => void }) {
  return (
    <aside className="fixed inset-y-3 left-3 z-30 hidden w-[264px] flex-col overflow-y-auto rounded-[30px] border border-line/70 bg-card p-5 lg:flex">
      <SidebarBody onNavigate={onNavigate} />
    </aside>
  )
}

function SidebarBody({ onNavigate }: { onNavigate: (s: Section) => void }) {
  const { user, section, theme, toggleTheme, logout, requestDelete, openQuickAdd } = useStore()
  const inNativeApp = nativeAvailable() || Capacitor.isNativePlatform()
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-1">
        <span className="bg-ember grid size-10 place-items-center rounded-[14px] text-white">
          <Logo className="size-5" />
        </span>
        <span className="text-xl font-semibold tracking-[-0.04em]">FinKart</span>
      </div>

      <div className="mt-6 flex items-center gap-3 rounded-[22px] bg-soft p-3">
        <Avatar name={user.name} />
        <div className="min-w-0">
          <p className="truncate font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted">{user.email}</p>
        </div>
      </div>

      <button onClick={(e) => openQuickAdd(undefined, undefined, e.currentTarget)} data-wave-direction="horizontal" className="mt-4 flex items-center justify-center gap-2 rounded-full bg-ink py-3 text-sm font-medium text-card transition hover:opacity-85 active:scale-[.97]">
        <Plus className="size-4" strokeWidth={2.2} /> Quick add
      </button>

      <nav className="mt-5 grid grid-cols-2 gap-1 lg:grid-cols-1">
        {NAV.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => onNavigate(id)}
            className={cx(
              'flex items-center gap-3 rounded-full px-4 py-2.5 text-[15px] transition',
              section === id ? 'bg-ember-500/10 font-medium text-ember-600 dark:text-ember-300' : 'text-ink/65 hover:bg-soft hover:text-ink',
            )}
          >
            <Icon className="size-[18px]" strokeWidth={1.7} />
            {label}
          </button>
        ))}
      </nav>

      <div className="mt-auto space-y-1 pt-6">
        {import.meta.env.MODE !== 'android' && !inNativeApp && (
          <a
            href="/FinKart-Preview.apk"
            download="FinKart-Preview.apk"
            className="flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-[15px] text-ink/65 transition hover:bg-soft hover:text-ink"
          >
            <Download className="size-[18px]" strokeWidth={1.7} aria-hidden="true" /> Get app
          </a>
        )}
        {nativeAvailable() && <button className="w-full rounded-full px-4 py-2.5 text-left text-[15px]" onClick={() => nativeRequest("/native/settings","POST")}>Shake, reminders & sync</button>}
        <button onClick={toggleTheme} className="flex w-full items-center justify-between rounded-full px-4 py-2.5 text-[15px] text-ink/65 transition hover:bg-soft hover:text-ink">
          <span className="flex items-center gap-3">
            {theme === 'dark' ? <Sun className="size-[18px]" strokeWidth={1.7} /> : <Moon className="size-[18px]" strokeWidth={1.7} />}
            {theme === 'dark' ? 'Light mode' : 'Dark mode'}
          </span>
          <span className={cx('relative h-5 w-9 rounded-full transition', theme === 'dark' ? 'bg-ember-500' : 'bg-bar')}>
            <span className={cx('absolute top-0.5 size-4 rounded-full bg-white shadow transition-all', theme === 'dark' ? 'left-[18px]' : 'left-0.5')} />
          </span>
        </button>
        <button onClick={logout} className="flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-[15px] text-ink/65 transition hover:bg-soft hover:text-ink">
          <LogOut className="size-[18px]" strokeWidth={1.7} /> Log out
        </button>
        <button onClick={requestDelete} className="flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-[15px] text-debit/80 transition hover:bg-debit/10 hover:text-debit">
          <Trash2 className="size-[18px]" strokeWidth={1.7} /> Delete account
        </button>
      </div>
    </div>
  )
}

function MobileNav({ section, go }: { section: Section; go: (s: Section) => void }) {
  const items = NAV.filter((n) => n.mobile)
  return (
    <nav className="fixed inset-x-0 bottom-[calc(1rem+var(--safe-bottom))] z-30 flex justify-center px-3 lg:hidden">
      <div className="flex items-center gap-0.5 rounded-full border border-line/70 bg-card/90 p-1.5 shadow-2xl shadow-black/15 backdrop-blur-xl">
        {items.map(({ id, mobile, icon: Icon }) => (
          <button
            key={id}
            onClick={() => go(id)}
            aria-label={mobile}
            className={cx('grid size-12 place-items-center rounded-full transition sm:size-[52px]', section === id ? 'bg-ink text-card' : 'text-ink/60 hover:text-ink')}
          >
            <Icon className="size-5" strokeWidth={1.7} />
          </button>
        ))}
      </div>
    </nav>
  )
}
