import { Pencil, Plus, Receipt, Trash2 } from 'lucide-react'
import { categoryTotals, dailySeries, monthKey, monthLabel, monthTotals, pctChange, shiftMonth } from '../../data'
import { useStore } from '../../store'
import { WaveChart } from '../charts'
import { Hero, HeroBtn, Overlap, SummaryCards } from '../layout'
import { Card, CardHeader, CatIcon, Delta, Empty, GlassPill, IconBtn, Money, TxRow } from '../ui'

export default function Ledger({ kind }: { kind: 'income' | 'expense' }) {
  const { txs, setTxs, month, openQuickAdd } = useStore()
  const income = kind === 'income'
  const cur = monthTotals(txs, month)[kind]
  const prev = monthTotals(txs, shiftMonth(month, -1))[kind]
  const change = pctChange(cur, prev)
  const rows = txs.filter((t) => t.type === kind && monthKey(t.date) === month)
  const cats = categoryTotals(txs, month, kind)
  const prevCats = Object.fromEntries(categoryTotals(txs, shiftMonth(month, -1), kind).map((c) => [c.name, c.value]))
  const data = dailySeries(txs, month, kind, true)
  const axis = data.map((d) => ({ ...d, label: `${monthLabel(month, 'short').split(' ')[0]} ${d.label}` }))

  return (
    <>
      <Hero
        className="!pb-28 md:!pb-36"
        eyebrow={
          <GlassPill>
            <Delta value={change} light suffix={`${income ? 'income' : 'spending'} vs last month`} />
          </GlassPill>
        }
        title={<Money value={cur} dim="text-white/50" className="text-[52px] md:text-[80px]" />}
        right={
          <HeroBtn icon={Plus} onClick={() => openQuickAdd(kind)}>
            {income ? 'Add income' : 'Add expense'}
          </HeroBtn>
        }
        bottom={<div className="-mx-5 md:-mx-9">{data.length > 1 ? <WaveChart data={axis} height={170} ticks={6} /> : null}</div>}
      >
        <p className="mt-3 text-white/80">
          Total {income ? 'income' : 'expenses'} in {monthLabel(month)} · {rows.length} {rows.length === 1 ? 'entry' : 'entries'}
        </p>
      </Hero>

      <Overlap>
        <SummaryCards />
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-12">
          <Card className="xl:col-span-8">
            <CardHeader title={income ? 'Income entries' : 'Expense entries'} sub="Hover a row to edit or delete" />
            {rows.length ? (
              <div className="-mx-2 space-y-0.5">
                {rows.map((t) => (
                  <TxRow
                    key={t.id}
                    tx={t}
                    showType={false}
                    actions={
                      <>
                        <IconBtn icon={Pencil} label="Edit" onClick={() => openQuickAdd(kind, t)} />
                        <IconBtn icon={Trash2} label="Delete" tone="danger" onClick={() => setTxs((a) => a.filter((x) => x.id !== t.id))} />
                      </>
                    }
                  />
                ))}
              </div>
            ) : (
              <Empty icon={Receipt} title={`No ${income ? 'income' : 'expenses'} yet`} text={`Use “${income ? 'Add income' : 'Add expense'}” to record your first entry for this month.`} />
            )}
          </Card>
          <div className="grid min-w-0 content-start gap-3 sm:grid-cols-2 xl:col-span-4 xl:grid-cols-1">
            <Card className="sm:col-span-2 xl:col-span-1">
              <CardHeader title={income ? 'Sources' : 'Categories'} />
              <div className="grid grid-cols-2 gap-2">
                {cats.map((c) => (
                  <div key={c.name} className="rounded-[20px] bg-soft p-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[13px] leading-tight text-muted">{c.name}</span>
                      <CatIcon name={c.name} className="!size-7 !bg-transparent" />
                    </div>
                    <Money value={c.value} className="mt-3 block text-xl font-medium tracking-[-0.03em]" />
                    <div className="mt-1 text-[11px]">
                      <Delta value={pctChange(c.value, prevCats[c.name] ?? 0)} upIsGood={income} suffix="" />
                    </div>
                  </div>
                ))}
              </div>
              {!cats.length && <p className="text-sm text-muted">Nothing recorded this month.</p>}
            </Card>
          </div>
        </div>
      </Overlap>
    </>
  )
}
