import { useRef, useState } from 'react'
import { Check, Pencil, Plus, X } from 'lucide-react'
import { EXPENSE_CATEGORIES, categoryTotals, monthLabel } from '../../data'
import { useStore } from '../../store'
import { GlassStack, Hero, Overlap, SummaryCards } from '../layout'
import { Card, CatIcon, IconBtn, Money, PrimaryBtn, cx, inputCls } from '../ui'

export default function Goals() {
  const { txs, month, goals, setGoals, requestAction } = useStore()
  const spent = Object.fromEntries(categoryTotals(txs, month).map((c) => [c.name, c.value]))
  const totalLimit = goals.reduce((s, g) => s + g.limit, 0)
  const totalSpent = goals.reduce((s, g) => s + (spent[g.category] ?? 0), 0)
  const free = EXPENSE_CATEGORIES.filter((c) => !goals.some((g) => g.category === c.name))
  const [newCat, setNewCat] = useState('')
  const [newLimit, setNewLimit] = useState('')
  const limitInput = useRef<HTMLInputElement>(null)
  const cat = free.some((c) => c.name === newCat) ? newCat : free[0]?.name
  const ratio = totalLimit ? totalSpent / totalLimit : 0

  return (
    <>
      <Hero
        eyebrow={`Monthly spending limits for ${monthLabel(month)}`}
        title="Goals"
        right={
          <GlassStack>
            <p className="text-sm text-white/80">Spent against limits</p>
            <div className="mt-2 flex items-baseline gap-2">
              <Money value={totalSpent} className="text-5xl font-medium tracking-[-0.05em]" dim="text-white/50" />
              <span className="text-white/60">
                / <Money value={totalLimit} dim="" />
              </span>
            </div>
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/15">
              <div className={cx('h-full rounded-full', ratio > 1 ? 'bg-amber-300' : 'bg-white')} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
            </div>
            <p className="mt-2 text-xs text-white/75">{ratio > 1 ? `Over budget by ${Math.round((ratio - 1) * 100)}%` : `${Math.round((1 - ratio) * 100)}% of your budget left`}</p>
          </GlassStack>
        }
      >
        <p className="mt-3 max-w-md text-white/80">Set a cap for each category and watch progress fill up as you spend.</p>
      </Hero>
      <Overlap>
        <SummaryCards />
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {goals.map((g) => {
            const s = spent[g.category] ?? 0
            const r = s / g.limit
            const over = r > 1
            return (
              <Card key={g.category} className="group">
                <div className="flex items-center gap-3">
                  <CatIcon name={g.category} />
                  <span className="flex-1 truncate text-lg font-medium tracking-[-0.02em]">{g.category}</span>
                  <IconBtn icon={X} label="Remove goal" tone="danger" onClick={() => requestAction({ title: 'Remove goal?', description: `Remove the ${g.category} spending limit? Your transactions will be kept.`, confirmLabel: 'Remove goal', destructive: true, successTitle: 'Goal removed', onConfirm: () => setGoals((a) => a.filter((x) => x.category !== g.category)) })} />
                </div>
                <Money value={s} className="mt-8 block text-[40px] font-medium leading-none tracking-[-0.05em]" />
                <div className="mt-2 flex items-center gap-2 text-sm text-muted">
                  of
                  <button onClick={() => requestAction({
                    title: 'Edit goal', confirmLabel: 'Save limit', successTitle: 'Goal updated',
                    description: <label className="block">Monthly limit for {g.category}<input ref={limitInput} defaultValue={g.limit} inputMode="decimal" aria-label="Monthly limit" className={cx(inputCls, 'mt-3')} /></label>,
                    onConfirm: async () => {
                      const amount = Number(limitInput.current?.value)
                      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter a limit greater than zero.')
                      return setGoals(a => a.map(x => x.category === g.category ? { ...x, limit: amount } : x))
                    },
                  })} className="inline-flex items-center gap-1 rounded-full px-1 font-medium text-ink hover:text-ember-600">
                    <Money value={g.limit} dim="opacity-50" /> <Pencil className="size-3" />
                  </button>
                </div>
                <div className="mt-6 h-2.5 overflow-hidden rounded-full bg-soft">
                  <div className={cx('h-full rounded-full transition-all duration-700', over ? 'bg-debit' : 'bg-gradient-to-r from-ember-800 via-ember-600 to-ember-500')} style={{ width: `${Math.min(100, r * 100)}%` }} />
                </div>
                <div className="mt-2 flex justify-between text-[13px]">
                  <span className={over ? 'font-medium text-debit' : 'text-muted'}>{Math.round(r * 100)}% used</span>
                  <span className={over ? 'font-medium text-debit' : 'text-muted'}>
                    {over ? 'Over by ' : ''}
                    <Money value={Math.abs(g.limit - s)} dim="" />
                    {over ? '' : ' left'}
                  </span>
                </div>
              </Card>
            )
          })}

          {free.length > 0 && (
            <Card className="border-dashed !bg-transparent">
              <p className="text-lg font-medium tracking-[-0.02em]">New limit</p>
              <p className="mt-1 text-sm text-muted">Cap spending in another category.</p>
              <form
                className="mt-6 space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault()
                  const v = parseFloat(newLimit)
                  if (!(v > 0) || !cat) return
                  if (await setGoals((a) => [...a, { category: cat, limit: v }])) setNewLimit('')
                }}
              >
                <select className={inputCls} value={cat} onChange={(e) => setNewCat(e.target.value)} aria-label="Category">
                  {free.map((c) => (
                    <option key={c.name}>{c.name}</option>
                  ))}
                </select>
                <input className={inputCls} inputMode="decimal" placeholder="Monthly limit" value={newLimit} onChange={(e) => setNewLimit(e.target.value.replace(/[^0-9.]/g, ''))} />
                <PrimaryBtn type="submit" className="w-full" disabled={!(parseFloat(newLimit) > 0)}>
                  <Plus className="size-4" /> Add limit
                </PrimaryBtn>
              </form>
            </Card>
          )}
        </div>
      </Overlap>
    </>
  )
}
