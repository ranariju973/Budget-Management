import { useRef, type PointerEvent } from 'react'
import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react'
import Loader from '../../components/common/Loader'
import { monthLabel, pctChange } from '../data'
import { Delta, Money } from './ui'

export default function BudgetBalance({ balance, previous, month, credits, debits, loading, available }: {
  balance: number; previous: number; month: string; credits: number; debits: number; loading: boolean; available: boolean;
}) {
  const card = useRef<HTMLDivElement>(null)
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !matchMedia('(hover: hover) and (pointer: fine)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rect = e.currentTarget.getBoundingClientRect()
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width))
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height))
    e.currentTarget.style.setProperty('--balance-tilt-x', `${(0.5 - y) * 4}deg`)
    e.currentTarget.style.setProperty('--balance-tilt-y', `${(x - 0.5) * 4}deg`)
    e.currentTarget.style.setProperty('--balance-spot-x', `${x * 100}%`)
    e.currentTarget.style.setProperty('--balance-spot-y', `${y * 100}%`)
  }
  const reset = () => {
    card.current?.style.setProperty('--balance-tilt-x', '0deg')
    card.current?.style.setProperty('--balance-tilt-y', '0deg')
  }
  return <div ref={card} className="budget-balance relative w-full pt-5 lg:w-[400px]" onPointerMove={move} onPointerLeave={reset}>
    <div aria-hidden className="budget-balance-back absolute inset-x-10 top-0 h-5 rounded-t-[26px] bg-white/10" />
    <div aria-hidden className="budget-balance-back absolute inset-x-5 top-2.5 h-2.5 rounded-t-[26px] bg-white/15" />
    <section className="budget-balance-panel glass relative isolate overflow-hidden rounded-[26px] p-6" aria-label="Budget balance">
      <div key={`${month}:${balance}:${available}`} aria-hidden className="budget-balance-shine pointer-events-none absolute inset-0" />
      <div className="relative z-10">
        <div className="flex items-center justify-between gap-3 text-sm text-white/85">
          <span className="flex items-center gap-2.5"><span className="budget-balance-wallet grid size-9 place-items-center rounded-xl"><Wallet className="size-4" strokeWidth={1.7} /></span><span>Budget balance</span></span>
          <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs tabular-nums">{monthLabel(month, 'short')}</span>
        </div>
        {available && !loading ? <Money countUp value={balance} className="mt-5 block text-center text-5xl font-medium tracking-[-0.05em] text-white md:text-[56px]" dim="text-white/50" /> : <div className="mt-5 grid min-h-14 place-items-center">{loading ? <Loader variant="skeleton" label="Loading balance" /> : <span>Balance unavailable</span>}</div>}
        <div className="mt-3 flex justify-center"><span className="rounded-full border border-white/10 bg-white/10 px-3 py-1"><Delta value={pctChange(balance, previous)} light suffix="vs last month" /></span></div>
        <div className="budget-balance-daily mt-5 grid grid-cols-2 gap-2 border-t border-white/15 pt-4">
          <div className="rounded-2xl bg-white/10 px-3 py-3">
            <p className="flex items-center gap-1 text-xs text-white/75"><ArrowDownLeft className="size-3.5" /> Credited today</p>
            <Money key={credits} value={credits} sign className="animate-rise mt-1 block text-lg font-medium text-green-100" dim="text-white/55" />
          </div>
          <div className="rounded-2xl bg-white/10 px-3 py-3">
            <p className="flex items-center gap-1 text-xs text-white/75"><ArrowUpRight className="size-3.5" /> Debited today</p>
            <Money key={debits} value={-debits} className="animate-rise mt-1 block text-lg font-medium text-red-100" dim="text-white/55" />
          </div>
        </div>
      </div>
    </section>
  </div>
}
