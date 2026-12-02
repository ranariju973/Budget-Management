import { useMemo, useState } from 'react'
import { Search as SearchIcon, SearchX } from 'lucide-react'
import { isCredit, type TxType } from '../../data'
import { useStore } from '../../store'
import { Hero, Overlap } from '../layout'
import { Card, CardHeader, Empty, Money, TxRow } from '../ui'
import { TYPE_OPTIONS } from './History'

type Sort = 'new' | 'old' | 'high' | 'low'
const glassInput = 'glass h-11 rounded-full px-4 text-sm text-white outline-none [color-scheme:dark] [&>option]:text-black'

export default function Search() {
  const { activityTxs: txs } = useStore()
  const [q, setQ] = useState('')
  const [type, setType] = useState<'all' | TxType>('all')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [sort, setSort] = useState<Sort>('new')

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    const r = txs.filter((t) => {
      if (type !== 'all' && t.type !== type) return false
      if (s && !`${t.title} ${t.category} ${t.person ?? ''} ${t.amount}`.toLowerCase().includes(s)) return false
      const d = new Date(t.date)
      if (from && d < new Date(`${from}T00:00`)) return false
      if (to && d > new Date(`${to}T23:59:59`)) return false
      return true
    })
    const by: Record<Sort, (a: (typeof r)[0], b: (typeof r)[0]) => number> = {
      new: (a, b) => +new Date(b.date) - +new Date(a.date),
      old: (a, b) => +new Date(a.date) - +new Date(b.date),
      high: (a, b) => b.amount - a.amount,
      low: (a, b) => a.amount - b.amount,
    }
    return [...r].sort(by[sort])
  }, [txs, q, type, from, to, sort])
  const net = rows.reduce((s, t) => s + (t.repayment || isCredit(t.type) ? t.amount : -t.amount), 0)

  return (
    <>
      <Hero eyebrow="Find any transaction by name, category, person or amount" title="Search" showMonth={false} className="!pb-24 md:!pb-28">
        <label className="mt-8 flex h-16 items-center gap-3 rounded-full bg-white px-6 text-[#0f0d0c] shadow-2xl shadow-black/20">
          <SearchIcon className="size-5 text-[#8b847f]" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Try “groceries”, “Maya” or “59.99”" className="h-full flex-1 bg-transparent text-lg outline-none placeholder:text-[#8b847f]" />
        </label>
        <div className="mt-3 flex flex-wrap gap-2">
          <select aria-label="Type" className={glassInput} value={type} onChange={(e) => setType(e.target.value as 'all' | TxType)}>
            {TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.value === 'all' ? 'All types' : o.label}
              </option>
            ))}
          </select>
          <input type="date" aria-label="From date" className={glassInput} value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" aria-label="To date" className={glassInput} value={to} onChange={(e) => setTo(e.target.value)} />
          <select aria-label="Sort" className={glassInput} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="new">Newest first</option>
            <option value="old">Oldest first</option>
            <option value="high">Amount: high to low</option>
            <option value="low">Amount: low to high</option>
          </select>
        </div>
      </Hero>
      <Overlap>
        <Card>
          <CardHeader
            title={`${rows.length} results`}
            sub={q ? `Matching “${q}”` : 'Showing all transactions'}
            action={
              <div className="text-right">
                <p className="text-xs text-muted">Net</p>
                <Money value={net} sign className={net >= 0 ? 'font-medium text-credit' : 'font-medium text-debit'} />
              </div>
            }
          />
          {rows.length ? (
            <div className="-mx-2 space-y-0.5">
              {rows.slice(0, 60).map((t) => (
                <TxRow key={t.id} tx={t} />
              ))}
              {rows.length > 60 && <p className="pt-4 text-center text-sm text-muted">Showing first 60 — refine your search to see more.</p>}
            </div>
          ) : (
            <Empty icon={SearchX} title="No matches" text="Nothing matches those filters. Try a broader search." />
          )}
        </Card>
      </Overlap>
    </>
  )
}
