import { useEffect, useMemo, useState } from 'react'
import { todayIndia } from '../../../services/financeService'
import Loader from '../../../components/common/Loader'
import { ArrowDownLeft, ArrowUpRight, Receipt } from 'lucide-react'
import { categoryTotals, dailySeries, monthKey, monthLabel, pctChange, shiftMonth } from '../../data'
import useHistoryPage, { historyRow } from '../../useHistoryPage'
import { useStore } from '../../store'
import { BarsChart } from '../charts'
import { GlassStack, Hero, HeroBtn, Overlap, SummaryCards } from '../layout'
import { Card, CardHeader, CatIcon, Delta, Empty, LinkBtn, Money, TransactionRows, TransactionSkeleton } from '../ui'

export default function Dashboard() {
  const { user, txs, month, goals, summary, daily, loading, totalsFor, pending, freshId, refresh, openQuickAdd, go } = useStore()
  const t = totalsFor(month)
  const balance = pending.length ? t.remainingBalance : summary?.remainingBalance ?? t.remainingBalance
  const prevBalance = totalsFor(shiftMonth(month, -1)).remainingBalance
  const preview = useHistoryPage({ month: Number(month.slice(5)), year: Number(month.slice(0, 4)), limit: 6, page: 1 })
  const [day, setDay] = useState(todayIndia)
  useEffect(() => {
    const rollover = () => setDay(todayIndia())
    const midnight = Date.parse(day + 'T00:00:00+05:30') + 86400000
    const timer = setTimeout(() => {
      rollover()
      if (document.visibilityState === 'visible') refresh()
    }, Math.max(25, midnight - Date.now() + 25))
    document.addEventListener('visibilitychange', rollover)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', rollover)
    }
  }, [day, refresh])
  const credits = daily?.date === day ? daily.credits : 0
  const debits = daily?.date === day ? daily.debits : 0
  const recent = useMemo(() => {
    const persisted = preview.data?.results.map(row => txs.find(t => t.recordId === row.record_id && !row.type.endsWith('_repayment')) ?? historyRow(row)) ?? []
    const add = pending.filter(tx => monthKey(tx.date) === month)
    return [...add, ...persisted].slice(0, 6)
  }, [preview.data, txs, pending, month])
  const cats = useMemo(() => categoryTotals(txs, month).slice(0, 5), [txs, month])
  const series = useMemo(() => dailySeries(txs, month, 'expense'), [txs, month])
  const first = user.name.split(' ')[0]

  return (
    <>
      <Hero
        eyebrow="Track your balance, recent activity, and financial goals"
        title={<>Welcome back, {first}!</>}
        right={
          <GlassStack>
            <div className="flex items-center justify-between text-sm text-white/80">
              <span>Budget balance</span>
              <span className="tabular-nums">{monthLabel(month, 'short')}</span>
            </div>
            {summary && !loading ? <Money countUp value={balance} className="mt-3 block text-center text-5xl font-medium tracking-[-0.05em] text-white md:text-[56px]" dim="text-white/50" /> : <div className="mt-3 grid min-h-14 place-items-center">{loading ? <Loader variant="skeleton" label="Loading balance" /> : <span>Balance unavailable</span>}</div>}
            <div className="mt-3 flex justify-center">
              <span className="rounded-full bg-white/15 px-3 py-1">
                <Delta value={pctChange(balance, prevBalance)} light suffix="vs last month" />
              </span>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-2">
              <div className="rounded-2xl bg-white/12 px-4 py-3">
                <p className="flex items-center gap-1 text-xs text-white/70">
                  <ArrowDownLeft className="size-3.5" /> Credited today
                </p>
                <Money key={credits} value={credits} sign className="animate-rise mt-1 block text-lg font-medium text-green-100" dim="text-white/55" />
              </div>
              <div className="rounded-2xl bg-white/12 px-4 py-3">
                <p className="flex items-center gap-1 text-xs text-white/70">
                  <ArrowUpRight className="size-3.5" /> Debited today
                </p>
                <Money key={debits} value={-debits} className="animate-rise mt-1 block text-lg font-medium text-red-100" dim="text-white/55" />
              </div>
            </div>
          </GlassStack>
        }
      >
        <div className="mt-8 flex flex-wrap gap-2">
          <HeroBtn icon={ArrowDownLeft} onClick={(e) => openQuickAdd('income', undefined, e.currentTarget)}>
            Add income
          </HeroBtn>
          <HeroBtn icon={ArrowUpRight} onClick={(e) => openQuickAdd('expense', undefined, e.currentTarget)}>
            Add expense
          </HeroBtn>
        </div>
      </Hero>

      <Overlap>
        <div className="grid gap-3 xl:grid-cols-12">
          <Card className="xl:col-span-7">
            <CardHeader title="Spending overview" sub={`Daily expenses · ${monthLabel(month)}`} action={<LinkBtn onClick={() => go('analytics')}>Analytics</LinkBtn>} />
            <Money countUp value={t.expense} className="block text-[44px] font-medium leading-none tracking-[-0.05em] md:text-[52px]" />
            <div className="mt-10">
              <BarsChart data={series} height={200} />
            </div>
          </Card>
          <div className="xl:col-span-5">
            <SummaryCards grid="grid-cols-2 h-full" />
          </div>
        </div>

        <div className="grid gap-3 xl:grid-cols-12">
          <Card className="xl:col-span-7">
            <CardHeader title="Recent transactions" action={<LinkBtn onClick={() => go('history')}>View all</LinkBtn>} />
            {preview.pending && !recent.length ? <TransactionSkeleton /> : (
              <>
                <TransactionRows rows={recent} freshId={freshId} />
                {preview.error && <p role="alert" className="text-sm text-debit">{preview.error} <button className="underline" onClick={preview.retry}>Retry</button></p>}
                {!recent.length && !preview.error && <Empty icon={Receipt} title="No activity yet" text="Transactions for this month will show up here." />}
              </>
            )}
          </Card>
          <Card className="xl:col-span-5">
            <CardHeader title="Top categories" action={<LinkBtn onClick={() => go('goals')}>Goals</LinkBtn>} />
            <div className="space-y-5">
              {cats.map((c) => {
                const goal = goals.find((g) => g.category === c.name)
                const ratio = goal ? c.value / goal.limit : c.value / (cats[0]?.value || 1)
                return (
                  <div key={c.name} className="flex items-center gap-3">
                    <CatIcon name={c.name} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="truncate text-[15px] font-medium">{c.name}</span>
                        <Money value={c.value} className="text-[15px] font-medium" />
                      </div>
                      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-soft">
                        <div className={ratio > 1 ? 'h-full rounded-full bg-debit' : 'h-full rounded-full bg-gradient-to-r from-ember-800 to-ember-500'} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-muted">{goal ? `${Math.round(ratio * 100)}% of ${monthLabel(month, 'short').split(' ')[0]} limit` : 'No limit set'}</p>
                    </div>
                  </div>
                )
              })}
              {!cats.length && <Empty icon={Receipt} title="Nothing spent" text="No expenses recorded this month." />}
            </div>
          </Card>
        </div>
      </Overlap>
    </>
  )
}
