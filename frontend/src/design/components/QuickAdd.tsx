import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { DistortionWave, type DistortionWaveHandle } from 'distortion-waves'
import { ArrowDownLeft, ArrowUpRight, HandCoins, Handshake, Check, LoaderCircle, Sparkles, X } from 'lucide-react'
import { CURRENCY, EXPENSE_CATEGORIES, INCOME_CATEGORIES, newId, fmt, fmtDay, type Tx, type TxType } from '../data'
import { useStore } from '../store'
import { todayIndia } from '../../services/financeService'
import { Field, cx, inputCls } from './ui'

const TYPES: { value: TxType; label: string; icon: typeof HandCoins }[] = [
  { value: 'income', label: 'Income', icon: ArrowDownLeft },
  { value: 'expense', label: 'Expense', icon: ArrowUpRight },
  { value: 'borrowed', label: 'Borrow', icon: HandCoins },
  { value: 'lent', label: 'Lend', icon: Handshake },
]

type QuickState = { type: TxType; tx?: Tx; source?: HTMLElement }

export default function QuickAdd({ state, onClose }: { state: QuickState | null; onClose: () => void }) {
  return state ? <Form key={state.tx?.id ?? state.type} initial={state} onClose={onClose} /> : null
}

function Form({ initial, onClose }: { initial: QuickState; onClose: () => void }) {
  const { setTxs } = useStore()
  const t = initial.tx
  const formId = useId()
  const dialog = useRef<HTMLDivElement>(null)
  const amountInput = useRef<HTMLInputElement>(null)
  const submitButton = useRef<HTMLButtonElement>(null)
  const wave = useRef<DistortionWaveHandle>(null)
  const savingRef = useRef(false)
  const [opened, setOpened] = useState(!!t)
  const [saving, setSaving] = useState(false)
  const [receipt, setReceipt] = useState<Tx | null>(null)
  const [finished, setFinished] = useState(false)
  const [error, setError] = useState('')
  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.current?.focus()
    const keydown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
      if (e.key !== 'Tab') return
      const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]') ?? [])
        .filter(el => el.getClientRects().length && !el.closest('[aria-hidden="true"], [inert]'))
      const first = controls[0], last = controls[controls.length - 1]
      if (!first) { e.preventDefault(); return }
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', keydown)
    return () => {
      document.body.style.overflow = overflow
      window.removeEventListener('keydown', keydown)
      if (previous?.isConnected) previous.focus()
    }
  }, [])

  useEffect(() => {
    if (opened) { amountInput.current?.focus(); return }
    let cancelled = false
    const frame = requestAnimationFrame(async () => {
      await wave.current?.prepare()
      if (!cancelled) wave.current?.play({ source: initial.source })
    })
    return () => { cancelled = true; cancelAnimationFrame(frame) }
  }, [opened, initial.source])

  useEffect(() => {
    if (receipt) submitButton.current?.focus()
  }, [receipt])

  useEffect(() => {
    if (!finished) return
    const timer = window.setTimeout(() => closeRef.current(), 1600)
    return () => clearTimeout(timer)
  }, [finished])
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
    if (!valid || savingRef.current || !opened || receipt) return
    const next: Tx = {
      id: t?.id ?? newId(),
      type,
      amount: Math.round(value * 100) / 100,
      date: date + 'T12:00:00+05:30',
      title: debt ? title.trim() || `${type === 'borrowed' ? 'Borrowed from' : 'Lent to'} ${person.trim()}` : title.trim(),
      category: debt ? 'Debt' : cat,
      ...(debt ? { person: person.trim(), status: t?.status ?? 'pending', due: due || undefined } : {}),
    }
    savingRef.current = true
    setSaving(true)
    setError('')
    const saved = await setTxs((all) => (t ? all.map((x) => (x.id === t.id ? next : x)) : [next, ...all]).sort((a, b) => +new Date(b.date) - +new Date(a.date)))
    savingRef.current = false
    setSaving(false)
    if (saved && t) onClose()
    else if (saved) setReceipt(next)
    else setError('This entry could not be saved. Your details are still here. Please try again.')
  }

  const selected = TYPES.find(x => x.value === type)!
  const Icon = selected.icon
  const form = (
    <form id={formId} onSubmit={submit} className="quick-add-view space-y-5" aria-busy={saving}>
      <fieldset disabled={saving || !!receipt || !opened} className="min-w-0 space-y-5 border-0 p-0">
      <div className="grid grid-cols-4 gap-1 rounded-[20px] bg-soft p-1">
        {TYPES.map(({ value: v, label, icon: Icon }) => (
          <button
            type="button"
            key={v}
            aria-pressed={type === v}
            disabled={!!t && v !== t.type}
            onClick={() => setType(v)}
            className={cx('flex flex-col items-center gap-1 rounded-2xl py-2.5 text-xs font-medium transition', type === v ? 'bg-ink text-card shadow' : 'text-muted hover:text-ink')}
          >
            <Icon className="size-4" strokeWidth={1.9} />
            {label}
          </button>
        ))}
      </div>

      <div className="quick-add-amount rounded-[24px] px-6 py-5 text-white">
        <span className="text-sm text-white/70">Amount</span>
        <div className="mt-1 flex items-baseline gap-1">
          <span className="text-4xl font-medium tracking-[-0.04em] text-white/60">{CURRENCY}</span>
          <input
            ref={amountInput}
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

      </fieldset>
      {error && <p role="alert" className="rounded-2xl bg-debit/10 p-3 text-sm text-debit">{error}</p>}
    </form>
  )

  const confirmation = (
    <div className="quick-add-view flex min-h-[480px] flex-col items-center justify-center text-center" role="status" aria-live="polite">
      <span className="quick-add-amount mb-5 grid size-20 place-items-center rounded-[28px] text-white"><Check className="size-9" /></span>
      <p className="text-sm font-medium text-muted">{selected.label} added</p>
      <h3 className="mt-2 text-5xl font-semibold tracking-[-0.05em]">{CURRENCY}{fmt(receipt?.amount ?? value)}</h3>
      <p className="mt-4 max-w-full break-words text-lg font-medium">{receipt?.title}</p>
      <p className="mt-2 text-sm text-muted">{receipt && fmtDay(receipt.date)}{receipt?.person ? ` · ${receipt.person}` : receipt ? ` · ${receipt.category}` : ''}</p>
      <p className="mt-8 text-sm text-muted">Entry saved. You're all set.</p>
    </div>
  )

  const overlay = (
    <>
      <div className="quick-add-header flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="quick-add-icon grid size-11 place-items-center rounded-2xl"><Icon className="size-5" /></span>
          <div><p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">FinKart</p><h2 className="text-xl font-semibold tracking-[-0.03em]">{t ? 'Edit entry' : receipt ? 'Entry saved' : 'Quick add'}</h2></div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full bg-soft text-muted hover:text-ink"><X className="size-4" /></button>
      </div>
      <div className="quick-add-footer">
        <button ref={submitButton} type={receipt ? 'button' : 'submit'} form={receipt ? undefined : formId} onClick={receipt ? onClose : undefined}
          disabled={!receipt && (!valid || saving || !opened)}
          className="quick-add-submit flex w-full items-center justify-center gap-2 rounded-full px-5 py-3.5 text-[15px] font-semibold text-white transition active:scale-[.98] disabled:opacity-45">
          {saving ? <><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" /> Saving entry…</> : receipt ? <><Check className="size-4" /> Done</> : t ? 'Save changes' : `Add ${selected.label.toLowerCase()}`}
        </button>
      </div>
    </>
  )

  return (
    <div className="quick-add-backdrop fixed inset-0 z-50 flex items-end justify-center bg-ember-950/45 p-3 pb-[calc(.75rem+var(--safe-bottom))] pt-[calc(.75rem+var(--safe-top))] backdrop-blur-sm sm:items-center" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={t ? 'Edit entry' : 'Quick add'} tabIndex={-1} className="quick-add-dialog w-full max-w-lg overflow-y-auto rounded-[30px] bg-card shadow-2xl outline-none">
        <DistortionWave key={opened ? 'save' : 'open'} ref={wave}
          type={opened ? 'vertical' : initial.source?.dataset.waveDirection === 'horizontal' ? 'horizontal' : 'center'}
          source={opened ? submitButton : initial.source}
          revealed={opened ? !!receipt : undefined}
          palette="colorful" resolution={Math.min(window.devicePixelRatio || 1, 1.5)} reducedMotion="system"
          waveStyle={{ anticipation: 0.12, travel: 0.55, linger: 0.1, rimFade: 0.2, particleCount: 20 }}
          onFinish={revealed => { if (!revealed) return; if (!opened) setOpened(true); else if (receipt) setFinished(true) }}
          className="quick-add-wave" style={{ borderRadius: 30, overflow: 'hidden', background: 'var(--card)' }}
          overlay={overlay} revealedContent={opened ? confirmation : form}>
          {opened ? form : <div className="quick-add-view quick-add-intro flex min-h-[620px] items-center justify-center"><Sparkles className="size-16 text-white/90" /></div>}
        </DistortionWave>
      </div>
    </div>
  )
}
