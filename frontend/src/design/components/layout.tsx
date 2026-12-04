import CloudSync from '../../components/finance/CloudSync'
import { useMemo, type ReactNode } from 'react'
import { ArrowDownLeft, ArrowUpRight, Bell, ChevronLeft, ChevronRight, HandCoins, Handshake, Plus } from 'lucide-react'
import { monthLabel, pctChange, shiftMonth } from '../data'
import { useStore } from '../store'
import { Avatar, Card, Delta, Money, cx } from './ui'

export function MonthSelector() {
  const { month, setMonth, months } = useStore()
  const i = months.indexOf(month)
  return (
    <div className="glass flex items-center rounded-full p-1 text-white">
      <button aria-label="Previous month" disabled={i <= 0} onClick={() => setMonth(months[i - 1])} className="grid size-8 place-items-center rounded-full bg-transparent text-white transition hover:bg-white/15 disabled:opacity-30">
        <ChevronLeft className="size-4" />
      </button>
      <span className="min-w-[104px] text-center text-sm font-medium tabular-nums sm:min-w-[120px]">{monthLabel(month, 'short')}</span>
      <button aria-label="Next month" disabled={i >= months.length - 1} onClick={() => setMonth(months[i + 1])} className="grid size-8 place-items-center rounded-full transition hover:bg-white/15 disabled:opacity-30">
        <ChevronRight className="size-4" />
      </button>
    </div>
  )
}

export function Hero({
  eyebrow,
  title,
  children,
  right,
  bottom,
  showMonth = true,
  className = '',
}: {
  eyebrow?: ReactNode
  title: ReactNode
  children?: ReactNode
  right?: ReactNode
  bottom?: ReactNode
  showMonth?: boolean
  className?: string
}) {
  const { user, openQuickAdd, openMenu } = useStore()
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
  return (
    <section className={cx('bg-ember relative overflow-hidden px-5 pb-24 pt-[calc(1.25rem+var(--safe-top))] text-white md:px-9 md:pb-32 md:pt-[calc(1.75rem+var(--safe-top))] lg:rounded-[32px]', className)}>
      <div className="relative flex items-center justify-between gap-3">
        <button onClick={openMenu} className="flex items-center gap-2 lg:hidden" aria-label="Open menu">
          <Avatar name={user.name} size="size-10" className="ring-white/30" />
        </button>
        <p className="hidden text-sm text-white/70 lg:block">{today}</p>
        <div className="flex items-center gap-2">
          <CloudSync />
          {showMonth && <MonthSelector />}
          <button aria-label="Notifications" className="glass relative hidden size-10 place-items-center rounded-full sm:grid">
            <Bell className="size-[18px]" strokeWidth={1.7} />
            <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-amber-300 ring-2 ring-[#a10e03]" />
          </button>
          <button onClick={(e) => openQuickAdd(undefined, undefined, e.currentTarget)} className="flex h-10 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-medium text-[#0f0d0c] shadow-lg shadow-black/10 transition hover:bg-white/90 active:scale-[.97] sm:px-4" aria-label="Quick add">
            <Plus className="size-4" strokeWidth={2.2} />
            <span className="hidden sm:inline">Quick add</span>
          </button>
        </div>
      </div>
      <div className="relative mt-9 grid items-end gap-8 md:mt-14 lg:grid-cols-[1fr_auto]">
        <div className="animate-rise min-w-0 static">
          {eyebrow && <div className="text-sm text-white/75 md:text-base">{eyebrow}</div>}
          <h1 className="mt-2 text-[40px] font-semibold leading-[0.95] tracking-[-0.05em] md:text-6xl">{title}</h1>
          {children}
        </div>
        {right && <div className="animate-rise [animation-delay:80ms]">{right}</div>}
      </div>
      {bottom && <div className="relative mt-8">{bottom}</div>}
    </section>
  )
}

/** Container for cards overlapping the bottom of the hero gradient. */
export function Overlap({ children }: { children: ReactNode }) {
  return <div className="relative -mt-16 space-y-3 px-2.5 sm:px-3 md:-mt-20">{children}</div>
}

export function HeroBtn({ children, onClick, icon: Icon }: { children: ReactNode; onClick?: React.MouseEventHandler<HTMLButtonElement>; icon?: typeof Plus }) {
  return (
    <button onClick={onClick} className="inline-flex h-12 min-w-[150px] items-center justify-center gap-2 rounded-full bg-white px-6 text-[15px] font-medium text-[#0f0d0c] shadow-lg shadow-black/10 transition hover:-translate-y-0.5 active:translate-y-0 active:scale-[.97] md:min-w-[200px]">
      {Icon && <Icon className="size-4" strokeWidth={1.9} />}
      {children}
    </button>
  )
}

/** Stacked glass card, echoing the layered card motif from the references. */
export function GlassStack({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx('relative w-full pt-5 lg:w-[400px]', className)}>
      <div className="absolute inset-x-10 top-0 h-12 rounded-t-[26px] bg-white/10" />
      <div className="absolute inset-x-5 top-2.5 h-12 rounded-t-[26px] bg-white/15" />
      <div className="glass relative rounded-[26px] p-6">{children}</div>
    </div>
  )
}

const SUMMARY = [
  { key: 'income', label: 'Income', icon: ArrowDownLeft, upGood: true },
  { key: 'expense', label: 'Expenses', icon: ArrowUpRight, upGood: false },
  { key: 'borrowed', label: 'Borrowed', icon: HandCoins, upGood: false },
  { key: 'lent', label: 'Lent', icon: Handshake, upGood: false },
] as const

export function SummaryCards({ grid = 'grid-cols-2 lg:grid-cols-4' }: { grid?: string }) {
  const { totalsFor, loading, month, go } = useStore()
  const cur = useMemo(() => totalsFor(month), [totalsFor, month])
  const prev = useMemo(() => totalsFor(shiftMonth(month, -1)), [totalsFor, month])
  const target = { income: 'income', expense: 'expenses', borrowed: 'borrowing', lent: 'lending' } as const
  return (
    <div className={cx('grid gap-3', grid)}>
      {SUMMARY.map(({ key, label, icon: Icon, upGood }) => (
        <button key={key} onClick={() => go(target[key])} className="text-left">
          <Card className="flex h-full flex-col justify-between gap-6 transition transition-[transform,box-shadow] duration-200 ease-[cubic-bezier(.16,1,.3,1)] hover:-translate-y-[3px] hover:shadow-[0_12px_24px_-8px_rgba(0,0,0,0.08)] md:gap-10">
            <div className="flex items-start justify-between">
              <span className="text-[17px] font-medium tracking-[-0.02em] md:text-xl">{label}</span>
              <Icon className="size-[18px] text-muted" strokeWidth={1.6} />
            </div>
            <div>
              {loading ? <span className="finance-skeleton block h-8 w-3/4 rounded-xl" /> : <Money countUp value={cur[key]} className="block text-[26px] font-medium tracking-[-0.04em] md:text-[34px]" />}
              <div className="mt-1.5">
                <Delta value={pctChange(cur[key], prev[key])} upIsGood={upGood} suffix="vs last month" />
              </div>
            </div>
          </Card>
        </button>
      ))}
    </div>
  )
}
