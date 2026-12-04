import { useState } from 'react'
import { categoryTotals, dailySeries, monthLabel, recentMonths, shiftMonth } from '../../data'
import { useStore } from '../../store'
import { Bubbles, WaveChart } from '../charts'
import { Hero, Overlap, SummaryCards } from '../layout'
import { Card, CardHeader, Money, cx } from '../ui'
import { ChartPie } from 'lucide-react'
import { Empty } from '../ui'

export default function Analytics() {
  const { txs, month, totalsFor } = useStore()
  const cats = categoryTotals(txs, month)
  const prevMap = Object.fromEntries(categoryTotals(txs, shiftMonth(month, -1)).map((c) => [c.name, c.value]))
  const total = totalsFor(month).expense
  const mon = monthLabel(month, 'short').split(' ')[0]
  const daily = dailySeries(txs, month, 'expense').map((d) => ({ ...d, label: `${mon} ${d.label}` }))
  const series = recentMonths(6).map((m) => ({ m, ...totalsFor(m) }))
  const [selectedMonth,setSelectedMonth] = useState(month)
  const selected = series.find(s=>s.m===selectedMonth) || series.at(-1)!
  const maxSeries = Math.max(...series.flatMap((s) => [s.income, s.expense]), 1)
  const maxCmp = Math.max(...cats.map((c) => Math.max(c.value, prevMap[c.name] ?? 0)), 1)

  return (
    <>
      <Hero
        eyebrow={`Where your money went in ${monthLabel(month)}`}
        title={<Money value={total} dim="text-white/50" className="text-[52px] md:text-[80px]" />}
        bottom={cats.length ? <Bubbles data={cats} /> : <p className="text-white/80">No expenses this month.</p>}
      >
        <p className="mt-3 text-white/80">Total spending across {cats.length} categories</p>
      </Hero>
      <Overlap>
        <SummaryCards />
        <div className="grid gap-3 xl:grid-cols-12">
          <Card className="xl:col-span-7">
            <CardHeader title="Daily trend" sub="Spending per day this month" />
            {daily.length > 1 ? <WaveChart data={daily} tone="ember" height={220} /> : <Empty icon={ChartPie} title="Not enough data" text="Check back after a few days of activity." />}
          </Card>
          <Card className="xl:col-span-5">
            <CardHeader title="Income vs expenses" sub="Last six months" />
            <div className="mb-5 flex flex-wrap gap-x-5 gap-y-2 text-sm" aria-live="polite"><span>{monthLabel(selected.m)}</span><span>Income <Money value={selected.income}/></span><span>Expenses <Money value={selected.expense}/></span></div>
            <div className="flex h-[250px] items-end gap-2 md:gap-4">
              {series.map((s) => (
                <div key={s.m} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                  <div className="flex h-full w-full items-end justify-center gap-1">
                    <div role="button" tabIndex={0} aria-label={`Income ${monthLabel(s.m)}: ${s.income.toFixed(2)}`} onFocus={()=>setSelectedMonth(s.m)} onPointerDown={()=>setSelectedMonth(s.m)} className="w-1/3 max-w-4 rounded-full bg-ink transition-all duration-700" style={{ height: `${(s.income / maxSeries) * 100}%` }} title={`Income ${s.income.toFixed(2)}`} />
                    <div role="button" tabIndex={0} aria-label={`Expenses ${monthLabel(s.m)}: ${s.expense.toFixed(2)}`} onFocus={()=>setSelectedMonth(s.m)} onPointerDown={()=>setSelectedMonth(s.m)} className="w-1/3 max-w-4 rounded-full bg-gradient-to-t from-ember-800 to-ember-500 transition-all duration-700" style={{ height: `${(s.expense / maxSeries) * 100}%` }} title={`Expenses ${s.expense.toFixed(2)}`} />
                  </div>
                  <span className={cx('text-xs', s.m === month ? 'font-semibold text-ink' : 'text-muted')}>{monthLabel(s.m, 'short').split(' ')[0]}</span>
                </div>
              ))}
            </div>
            <div className="mt-4 flex gap-4 text-xs text-muted">
              <span className="flex items-center gap-1.5">
                <i className="size-2.5 rounded-full bg-ink" /> Income
              </span>
              <span className="flex items-center gap-1.5">
                <i className="size-2.5 rounded-full bg-ember-500" /> Expenses
              </span>
            </div>
          </Card>
        </div>
        <Card>
          <CardHeader title="Category comparison" sub={`${monthLabel(month)} vs ${monthLabel(shiftMonth(month, -1))}`} />
          <div className="grid gap-x-10 gap-y-5 md:grid-cols-2">
            {cats.map((c) => {
              const prev = prevMap[c.name] ?? 0
              return (
                <div key={c.name}>
                  <div className="mb-2 flex items-baseline justify-between gap-2">
                    <span className="text-[15px] font-medium">{c.name}</span>
                    <span className="text-sm text-muted">
                      <Money value={c.value} className="font-medium text-ink" /> · was <Money value={prev} dim="" />
                    </span>
                  </div>
                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-gradient-to-r from-ember-800 to-ember-500" style={{ width: `${Math.max(2, (c.value / maxCmp) * 100)}%` }} />
                    <div className="h-2 rounded-full bg-bar" style={{ width: `${Math.max(2, (prev / maxCmp) * 100)}%` }} />
                  </div>
                </div>
              )
            })}
          </div>
        </Card>
      </Overlap>
    </>
  )
}
