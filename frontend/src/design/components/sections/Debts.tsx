import { useState } from 'react'
import { CalendarClock, Check, HandCoins, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react'
import { fmtDay, type Tx } from '../../data'
import { useStore } from '../../store'
import { GlassStack, Hero, HeroBtn, Overlap, SummaryCards } from '../layout'
import { Avatar, Card, CardHeader, Chips, Empty, IconBtn, Money, cx } from '../ui'

export default function Debts({ kind }: { kind: 'borrowed' | 'lent' }) {
  const { txs, setTxs, requestAction, openQuickAdd } = useStore()
  const [filter, setFilter] = useState<'all' | 'pending' | 'repaid'>('all')
  const borrowed = kind === 'borrowed'
  const all = txs.filter((t) => t.type === kind)
  const pending = all.filter((t) => t.status !== 'repaid')
  const outstanding = pending.reduce((s, t) => s + t.amount, 0)
  const total = all.reduce((s, t) => s + t.amount, 0)
  const repaid = total - outstanding
  const rows = all.filter((t) => filter === 'all' || (filter === 'repaid' ? t.status === 'repaid' : t.status !== 'repaid'))
  const toggle = (t: Tx) => setTxs((a) => a.map((x) => (x.id === t.id ? { ...x, status: 'repaid' } : x)))

  return (
    <>
      <Hero
        eyebrow={borrowed ? 'Money you owe to others' : 'Money others owe you'}
        title={borrowed ? 'Borrowing' : 'Lending'}
        right={
          <GlassStack>
            <p className="text-sm text-white/80">Outstanding</p>
            <Money value={outstanding} className="mt-2 block text-5xl font-medium tracking-[-0.05em]" dim="text-white/50" />
            <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/15">
              <div className="h-full rounded-full bg-white" style={{ width: `${total ? (repaid / total) * 100 : 0}%` }} />
            </div>
            <div className="mt-2 flex justify-between text-xs text-white/75">
              <span>
                <Money value={repaid} dim="" /> repaid
              </span>
              <span>
                {pending.length} open · {all.length - pending.length} closed
              </span>
            </div>
          </GlassStack>
        }
      >
        <p className="mt-3 max-w-md text-white/80">
          {borrowed ? 'Keep track of who lent you money and mark loans as repaid when you settle them.' : 'See who still owes you and mark repayments as they come in.'}
        </p>
        <div className="mt-8">
          <HeroBtn icon={Plus} onClick={(e) => openQuickAdd(kind, undefined, e.currentTarget)}>
            {borrowed ? 'Record borrowing' : 'Record lending'}
          </HeroBtn>
        </div>
      </Hero>

      <Overlap>
        <SummaryCards />
        <Card>
          <CardHeader
            title={borrowed ? 'Loans taken' : 'Loans given'}
            sub="All records, across every month"
            action={
              <Chips
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'pending', label: 'Pending' },
                  { value: 'repaid', label: 'Repaid' },
                ]}
              />
            }
          />
          {rows.length ? (
            <div className="grid gap-2 md:grid-cols-2">
              {rows.map((t) => {
                const done = t.status === 'repaid'
                const overdue = !done && t.due && new Date(t.due) < new Date()
                return (
                  <div key={t.id} className="group flex flex-col gap-4 rounded-[24px] bg-soft p-4 md:p-5">
                    <div className="flex items-center gap-3">
                      <Avatar name={t.person ?? '?'} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium">{t.person}</p>
                        <p className="truncate text-[13px] text-muted">{t.title}</p>
                      </div>
                      <div className="flex opacity-100 transition md:opacity-0 md:group-hover:opacity-100">
                        <IconBtn icon={Pencil} label="Edit" onClick={(e) => openQuickAdd(kind, t, e.currentTarget)} />
                        <IconBtn icon={Trash2} label="Delete" tone="danger" onClick={() => requestAction({ title: 'Delete entry?', description: <>Remove <strong className="text-ink">{t.title}</strong> from your records? This cannot be undone.</>, confirmLabel: 'Delete entry', destructive: true, successTitle: 'Entry deleted', onConfirm: () => setTxs((a) => a.filter((x) => x.id !== t.id)) })} />
                      </div>
                    </div>
                    <div className="flex items-end justify-between gap-3">
                      <div>
                        <Money value={t.amount} className={cx('block text-[28px] font-medium tracking-[-0.04em]', done && 'text-muted line-through decoration-1')} />
                        <p className={cx('mt-1 flex items-center gap-1 text-xs', overdue ? 'text-debit' : 'text-muted')}>
                          <CalendarClock className="size-3.5" />
                          {fmtDay(t.date)}
                          {t.due && ` · due ${fmtDay(t.due)}`}
                          {overdue && ' · overdue'}
                        </p>
                      </div>
                      <button
                        disabled={done}
                        onClick={() => requestAction({ title: 'Record repayment?', description: 'Confirm this repayment and update the outstanding debt.', confirmLabel: 'Mark repaid', successTitle: 'Repayment recorded', onConfirm: () => toggle(t) })}
                        className={cx(
                          'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium transition',
                          done ? 'bg-credit/10 text-credit hover:bg-credit/15' : 'bg-ember-500/12 text-ember-600 hover:bg-ember-500/20 dark:text-ember-300',
                        )}
                      >
                        {done ? <Check className="size-3.5" /> : <RotateCcw className="size-3.5" />}
                        {done ? 'Repaid' : 'Mark repaid'}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <Empty icon={HandCoins} title="Nothing here" text={borrowed ? 'No borrowing records match this filter.' : 'No lending records match this filter.'} />
          )}
        </Card>
      </Overlap>
    </>
  )
}
