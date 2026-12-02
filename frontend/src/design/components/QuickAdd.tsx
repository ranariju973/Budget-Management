import { useState, type FormEvent } from 'react'
import { ArrowDownLeft, ArrowUpRight, HandCoins, Handshake } from 'lucide-react'
import { CURRENCY, EXPENSE_CATEGORIES, INCOME_CATEGORIES, newId, type Tx, type TxType } from '../data'
import { useStore } from '../store'
import { todayIndia } from '../../services/financeService'
import { Field, Modal, PrimaryBtn, cx, inputCls } from './ui'

const TYPES: { value: TxType; label: string; icon: typeof HandCoins }[] = [
  { value: 'income', label: 'Income', icon: ArrowDownLeft },
  { value: 'expense', label: 'Expense', icon: ArrowUpRight },
  { value: 'borrowed', label: 'Borrow', icon: HandCoins },
  { value: 'lent', label: 'Lend', icon: Handshake },
]

export default function QuickAdd({ state, onClose }: { state: { type: TxType; tx?: Tx } | null; onClose: () => void }) {
  return (
    <Modal open={!!state} onClose={onClose} title={state?.tx ? 'Edit entry' : 'Quick add'}>
      {state && <Form key={state.tx?.id ?? state.type} initial={state} onClose={onClose} />}
    </Modal>
  )
}

function Form({ initial, onClose }: { initial: { type: TxType; tx?: Tx }; onClose: () => void }) {
  const { setTxs } = useStore()
  const t = initial.tx
  const [type, setType] = useState<TxType>(t?.type ?? initial.type)
  const [amount, setAmount] = useState(t ? String(t.amount) : '')
  const [title, setTitle] = useState(t?.title ?? '')
  const [category, setCategory] = useState(t?.category ?? '')
  const [person, setPerson] = useState(t?.person ?? '')
  const [date, setDate] = useState(t?.date.slice(0, 10) ?? todayIndia())
  const [due, setDue] = useState(t?.due ?? '')
  const debt = type === 'borrowed' || type === 'lent'
  const cats = type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES
  const cat = (type === t?.type || cats.some((c) => c.name === category)) && category ? category : cats[0].name
  const value = Number(amount)
  const valid = Number.isFinite(value) && /^\d+(\.\d{1,2})?$/.test(amount) && !!date && value > 0 && (debt ? person.trim() : title.trim())

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!valid) return
    const next: Tx = {
      id: t?.id ?? newId(),
      type,
      amount: Math.round(value * 100) / 100,
      date: date + 'T12:00:00+05:30',
      title: debt ? title.trim() || `${type === 'borrowed' ? 'Borrowed from' : 'Lent to'} ${person.trim()}` : title.trim(),
      category: debt ? 'Debt' : cat,
      ...(debt ? { person: person.trim(), status: t?.status ?? 'pending', due: due || undefined } : {}),
    }
    if (!t) onClose()
    const saved = await setTxs((all) => (t ? all.map((x) => (x.id === t.id ? next : x)) : [next, ...all]).sort((a, b) => +new Date(b.date) - +new Date(a.date)))
    if (saved && t) onClose()
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="grid grid-cols-4 gap-1 rounded-[20px] bg-soft p-1">
        {TYPES.map(({ value: v, label, icon: Icon }) => (
          <button
            type="button"
            key={v}
            disabled={!!t && v !== t.type}
            onClick={() => setType(v)}
            className={cx('flex flex-col items-center gap-1 rounded-2xl py-2.5 text-xs font-medium transition', type === v ? 'bg-ink text-card shadow' : 'text-muted hover:text-ink')}
          >
            <Icon className="size-4" strokeWidth={1.9} />
            {label}
          </button>
        ))}
      </div>

      <div className="bg-ember rounded-[24px] px-6 py-5 text-white">
        <span className="text-sm text-white/70">Amount</span>
        <div className="mt-1 flex items-baseline gap-1">
          <span className="text-4xl font-medium tracking-[-0.04em] text-white/60">{CURRENCY}</span>
          <input
            autoFocus
            aria-label="Amount"
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
            placeholder="0.00"
            className="w-full bg-transparent text-5xl font-medium tracking-[-0.05em] text-white outline-none placeholder:text-white/40"
          />
        </div>
      </div>

      {debt ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={type === 'borrowed' ? 'Borrowed from' : 'Lent to'}>
            <input className={inputCls} value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Name" />
          </Field>
          <Field label="Due date (optional)">
            <input type="date" className={inputCls} value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
          <Field label="Note (optional)" className="sm:col-span-2">
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What was it for?" />
          </Field>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" className="sm:col-span-2">
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={type === 'income' ? 'e.g. Salary' : 'e.g. Weekly groceries'} />
          </Field>
          <Field label="Category">
            <select className={inputCls} value={cat} onChange={(e) => setCategory(e.target.value)}>
              {!cats.some(c => c.name === cat) && <option>{cat}</option>}
              {cats.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
      )}
      {debt && (
        <Field label="Date">
          <input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      )}

      <PrimaryBtn type="submit" disabled={!valid} className="w-full py-3.5">
        {t ? 'Save changes' : `Add ${TYPES.find((x) => x.value === type)!.label.toLowerCase()}`}
      </PrimaryBtn>
    </form>
  )
}
