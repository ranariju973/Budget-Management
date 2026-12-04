import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, History as HistoryIcon, X } from 'lucide-react'
import { type TxType } from '../../data'
import { useStore } from '../../store'
import useHistoryPage, { historyRow } from '../../useHistoryPage'
import { Hero, Overlap, SummaryCards } from '../layout'
import { Card, CardHeader, Chips, Empty, TransactionRows, TransactionSkeleton, cx, inputCls } from '../ui'

const PAGE = 8
export const TYPE_OPTIONS: { value: 'all' | TxType; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'income', label: 'Income' },
  { value: 'expense', label: 'Expenses' },
  { value: 'borrowed', label: 'Borrowed' },
  { value: 'lent', label: 'Lent' },
]

export default function History() {
  const { pending: queued, freshId } = useStore()
  const [type, setType] = useState<'all' | TxType>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [page, setPage] = useState(0)
  const recordType = { all: '', income: 'income', expense: 'expense', borrowed: 'borrow', lent: 'lend' }[type]
  const { data, pending, error, retry } = useHistoryPage({ page: page + 1, limit: PAGE, from, to, recordType })
  const rows = useMemo(() => {
    const changes = new Map(queued.map(t => [t.type + ':' + t.recordId,t]));
    const saved = (data?.results.map(historyRow) ?? []).flatMap(t => {const change=changes.get(t.type+':'+t.recordId);return change ? change.deleted ? [] : [{...t,...change}] : [t];})
    if (page !== 0) return saved
    const matching = queued.filter(tx => {
      if(tx.deleted || saved.some(t => t.recordId === tx.recordId))return false
      const date = tx.date.slice(0, 10)
      return (type === 'all' || tx.type === type) && (!from || date >= from) && (!to || date <= to)
    })
    return [...matching, ...saved].slice(0, PAGE)
  }, [data, queued, page, type, from, to])
  const pages = Math.max(1, data?.pagination.totalPages ?? 1)
  useEffect(() => {
    if (data && page >= pages) setPage(pages - 1)
  }, [data, page, pages])
  const set = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v)
    setPage(0)
  }

  return (
    <>
      <Hero eyebrow="Every transaction, in one place" title="History" showMonth={false} />
      <Overlap>
        <SummaryCards />
        <Card>
          <CardHeader title="Transactions" sub={data ? `${data.pagination.total} matching` : undefined} />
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
          {error && <p role="alert" className="my-4 text-sm text-debit">{error} <button className="underline" onClick={retry}>Retry</button></p>}
          {pending ? <TransactionSkeleton count={PAGE} /> : (
            <>
              <TransactionRows rows={rows} freshId={freshId} />
              {data && !rows.length && <Empty icon={HistoryIcon} title="No transactions" text="Try a different type or widen the date range." />}
            </>
          )}
          <div className="mt-5 flex items-center justify-between border-t border-line pt-5">
            <span className="text-sm text-muted tabular-nums">
              Page {page + 1}{data ? ` of ${pages}` : ''}
            </span>
            <div className="flex gap-2">
              <button disabled={page === 0 || pending} onClick={() => setPage(page - 1)} aria-label="Previous page" className="grid size-10 place-items-center rounded-full bg-soft transition hover:bg-ink hover:text-card disabled:opacity-30 disabled:hover:bg-soft disabled:hover:text-ink">
                <ChevronLeft className="size-4" />
              </button>
              <button disabled={pending || page >= pages - 1} onClick={() => setPage(page + 1)} aria-label="Next page" className="grid size-10 place-items-center rounded-full bg-soft transition hover:bg-ink hover:text-card disabled:opacity-30 disabled:hover:bg-soft disabled:hover:text-ink">
                <ChevronRight className="size-4" />
              </button>
            </div>
          </div>
        </Card>
      </Overlap>
    </>
  )
}
