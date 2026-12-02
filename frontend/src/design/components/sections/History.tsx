import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, History as HistoryIcon, X } from 'lucide-react'
import { type TxType } from '../../data'
import { useStore } from '../../store'
import { Hero, Overlap, SummaryCards } from '../layout'
import { Card, CardHeader, Chips, Empty, TxRow, cx, inputCls } from '../ui'

const PAGE = 8
export const TYPE_OPTIONS: { value: 'all' | TxType; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expenses' },
  { value: 'borrowed', label: 'Borrowed' },
  { value: 'lent', label: 'Lent' },
]

export default function History() {
  const { activityTxs: txs } = useStore()
  const [type, setType] = useState<'all' | TxType>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(0)
  const rows = useMemo(
    () =>
      txs.filter((t) => {
        if (type !== 'all' && t.type !== type) return false
        const d = new Date(t.date)
        if (from && d < new Date(`${from}T00:00`)) return false
        if (to && d > new Date(`${to}T23:59:59`)) return false
        return true
      }),
    [txs, type, from, to],
  )
  const pages = Math.max(1, Math.ceil(rows.length / PAGE))
  const p = Math.min(page, pages - 1)
  const set = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v)
    setPage(0)
  }

  return (
    <>
      <Hero eyebrow="Every transaction, in one place" title="History" showMonth={false}>
        <p className="mt-3 text-white/80">
          {txs.length} transactions recorded across {new Set(txs.map((t) => t.date.slice(0, 7))).size} months
        </p>
      </Hero>
      <Overlap>
        <SummaryCards />
        <Card>
          <CardHeader title="Transactions" sub={`${rows.length} matching`} />
          <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <Chips value={type} onChange={set(setType)} options={TYPE_OPTIONS} />
            <div className="flex items-center gap-2">
              <input type="date" aria-label="From date" className={cx(inputCls, '!py-2.5 text-sm')} value={from} onChange={(e) => set(setFrom)(e.target.value)} />
              <span className="text-muted">–</span>
              <input type="date" aria-label="To date" className={cx(inputCls, '!py-2.5 text-sm')} value={to} onChange={(e) => set(setTo)(e.target.value)} />
              {(from || to) && (
                <button aria-label="Clear dates" onClick={() => (setFrom(''), setTo(''))} className="grid size-10 shrink-0 place-items-center rounded-full bg-soft text-muted hover:text-ink">
                  <X className="size-4" />
                </button>
              )}
            </div>
          </div>
          {rows.length ? (
            <div className="-mx-2 space-y-0.5">
              {rows.slice(p * PAGE, p * PAGE + PAGE).map((t) => (
                <TxRow key={t.id} tx={t} />
              ))}
            </div>
          ) : (
            <Empty icon={HistoryIcon} title="No transactions" text="Try a different type or widen the date range." />
          )}
          <div className="mt-5 flex items-center justify-between border-t border-line pt-5">
            <span className="text-sm text-muted tabular-nums">
              Page {p + 1} of {pages}
            </span>
            <div className="flex gap-2">
              <button disabled={p === 0} onClick={() => setPage(p - 1)} aria-label="Previous page" className="grid size-10 place-items-center rounded-full bg-soft transition hover:bg-ink hover:text-card disabled:opacity-30 disabled:hover:bg-soft disabled:hover:text-ink">
                <ChevronLeft className="size-4" />
              </button>
              <button disabled={p >= pages - 1} onClick={() => setPage(p + 1)} aria-label="Next page" className="grid size-10 place-items-center rounded-full bg-soft transition hover:bg-ink hover:text-card disabled:opacity-30 disabled:hover:bg-soft disabled:hover:text-ink">
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        </Card>
      </Overlap>
    </>
  )
}
