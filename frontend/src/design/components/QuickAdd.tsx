import { useEffect, useLayoutEffect, useId, useRef, useState, type FormEvent } from 'react'
import { DistortionWave, snapshot, type CaptureRequest, type DistortionWaveHandle } from 'distortion-waves'
import { ArrowDownLeft, ArrowUpRight, HandCoins, Handshake, Check, LoaderCircle, X, ArrowRight } from 'lucide-react'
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

// Tailwind's zero-width solid borders must be explicit in the snapshot.
// Otherwise the capture's clean document supplies medium-width borders.
async function captureEntry({ element, slot, width, height, scale, background, ignore }: CaptureRequest) {
  const layer = element.querySelector(`[data-dw-layer="${slot === 'content' ? 'content' : 'revealed'}"]`)
  const picture = await snapshot(element, {
    width, height, scale, background, skip: ignore,
    force: el => {
      const computed = getComputedStyle(el)
      return {
        'border-top-width': computed.borderTopWidth,
        'border-right-width': computed.borderRightWidth,
        'border-bottom-width': computed.borderBottomWidth,
        'border-left-width': computed.borderLeftWidth,
        ...(el === element ? {
          position: 'absolute', left: '0', top: '0', right: 'auto', bottom: 'auto',
          width: `${width}px`, height: `${height}px`, margin: '0',
          'border-radius': '0', transform: 'none', translate: 'none',
          opacity: '1', visibility: 'visible',
        } : el === layer ? { opacity: '1', visibility: 'visible' } : {}),
      }
    },
  })
  return picture.canvas
}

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
    if (t) return
    let cancelled = false
    const frame = requestAnimationFrame(async () => {
      await wave.current?.prepare()
      if (cancelled) return
      const root = wave.current?.element?.getBoundingClientRect()
      const trigger = initial.source?.getBoundingClientRect()
      // A page button may sit outside the card. Project its position onto
      // the nearest card edge so the wave starts visibly at that edge.
      const source = root && trigger ? {
        x: Math.max(0, Math.min(root.width - 32, trigger.left + trigger.width / 2 - root.left - 16)),
        y: Math.max(0, Math.min(root.height - 32, trigger.top + trigger.height / 2 - root.top - 16)),
        w: 32, h: 32,
      } : undefined
      wave.current?.play({ source })
    })
    return () => { cancelled = true; cancelAnimationFrame(frame) }
  }, [initial.source, t])

  useLayoutEffect(() => {
    if (!opened) return
    // The opening pass carries the form into itself. Reset its progress
    // before attaching the receipt, retaining the same canvas and DOM.
    wave.current?.reset()
    amountInput.current?.focus()
  }, [opened])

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
    <form id={formId} onSubmit={submit} className="quick-add-view" aria-busy={saving}>
      <fieldset disabled={saving || !!receipt || !opened} className="quick-add-fields min-w-0 space-y-4 border-0 p-0">
      <div className="quick-add-amount">
        <div className="flex items-center justify-between gap-2">
          <span className="quick-add-amount-label">Amount</span>
          <span className="quick-add-currency">INR <span aria-hidden>·</span> Indian Rupee</span>
        </div>
        <div className="quick-add-amount-input">
          <span aria-hidden>{CURRENCY}</span>
          <input ref={amountInput} aria-label="Amount" inputMode="decimal" value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="0.00" />
        </div>
        <p className="quick-add-amount-hint">{type === 'income' ? 'Money coming your way' : type === 'expense' ? 'A little clarity for every spend' : type === 'borrowed' ? 'Keep track of what you owe' : 'Keep track of what comes back'}</p>
      </div>

      <div className="quick-add-types" aria-label="Entry type">
        {TYPES.map(({ value: v, label, icon: TypeIcon }) => (
          <button type="button" key={v} aria-pressed={type === v} disabled={!!t && v !== t.type}
            onClick={() => setType(v)} className={cx('quick-add-type', type === v && 'is-selected')}>
            <TypeIcon className="size-4" strokeWidth={1.8} />{label}
          </button>
        ))}
      </div>

      {debt ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={type === 'borrowed' ? 'Borrowed from' : 'Lent to'}>
            <input className={cx(inputCls, 'quick-add-input')} value={person} onChange={(e) => setPerson(e.target.value)} placeholder="Name" />
          </Field>
          <Field label="Due date (optional)">
            <input type="date" className={cx(inputCls, 'quick-add-input')} value={due} onChange={(e) => setDue(e.target.value)} />
          </Field>
          <Field label="Note (optional)" className="sm:col-span-2">
            <input className={cx(inputCls, 'quick-add-input')} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="What was it for?" />
          </Field>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Title" className="sm:col-span-2">
            <input className={cx(inputCls, 'quick-add-input')} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={type === 'income' ? 'e.g. Salary' : 'e.g. Weekly groceries'} />
          </Field>
          <Field label="Category">
            <select className={cx(inputCls, 'quick-add-input')} value={cat} onChange={(e) => setCategory(e.target.value)}>
              {!cats.some(c => c.name === cat) && <option>{cat}</option>}
              {cats.map((c) => (
                <option key={c.name}>{c.name}</option>
              ))}
            </select>
          </Field>
          <Field label="Date">
            <input type="date" className={cx(inputCls, 'quick-add-input')} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
      )}
      {debt && (
        <Field label="Date">
          <input type="date" className={cx(inputCls, 'quick-add-input')} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      )}

      </fieldset>
      {error && <p role="alert" className="rounded-2xl bg-debit/10 p-3 text-sm text-debit">{error}</p>}
    </form>
  )

  const confirmation = (
    <div className="quick-add-view quick-add-receipt" role="status" aria-live="polite">
      <span className="quick-add-check"><Check className="size-9" /></span>
      <p className="quick-add-receipt-label">{selected.label} added successfully</p>
      <h3 className="mt-2 text-5xl font-semibold tracking-[-0.05em]">{CURRENCY}{fmt(receipt?.amount ?? value)}</h3>
      <p className="mt-4 max-w-full break-words text-lg font-medium">{receipt?.title}</p>
      <p className="mt-2 text-sm text-muted">{receipt && fmtDay(receipt.date)}{receipt?.person ? ` · ${receipt.person}` : receipt ? ` · ${receipt.category}` : ''}</p>
      <div className="quick-add-receipt-rule" /><p className="text-sm text-muted">A little more organized. All done.</p>
    </div>
  )

  const overlay = (
    <>
      <div className="quick-add-header flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="quick-add-icon grid size-11 place-items-center rounded-2xl"><Icon className="size-5" /></span>
          <div><p className="quick-add-eyebrow">{receipt ? 'ALL SET' : t ? 'YOUR TRANSACTION' : 'NEW TRANSACTION'}</p><h2 className="quick-add-title">{t ? 'Edit entry' : receipt ? 'Entry saved' : `Add ${selected.label.toLowerCase()}`}</h2></div>
        </div>
        <button type="button" onClick={onClose} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full bg-soft text-muted hover:text-ink"><X className="size-4" /></button>
      </div>
      <div className="quick-add-footer">
        <button ref={submitButton} type={receipt ? 'button' : 'submit'} form={receipt ? undefined : formId} onClick={receipt ? onClose : undefined}
          disabled={!receipt && (!valid || saving || !opened)}
          className="quick-add-submit">
          {saving ? <><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" /> Saving entry…</> : receipt ? <><Check className="size-4" /> Done</> : t ? 'Save changes' : <>Add {selected.label.toLowerCase()}<ArrowRight className="size-4" /></>}
        </button>
      </div>
    </>
  )

  return (
    <div className="quick-add-backdrop fixed inset-0 z-50 flex items-end justify-center bg-[#17132b]/50 p-3 pb-[calc(.75rem+var(--safe-bottom))] pt-[calc(.75rem+var(--safe-top))] backdrop-blur-[6px] sm:items-center" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
      <div ref={dialog} role="dialog" aria-modal="true" aria-label={t ? 'Edit entry' : 'Quick add'} tabIndex={-1} className="quick-add-dialog w-full max-w-lg overflow-y-auto rounded-[30px] bg-card shadow-2xl outline-none">
        <DistortionWave ref={wave}
          type={opened ? 'vertical' : initial.source?.dataset.waveDirection === 'horizontal' ? 'horizontal' : 'center'}
          source={opened ? submitButton : initial.source}
          revealed={opened ? !!receipt : undefined}
          capture={captureEntry} palette="colorful" resolution={Math.min(window.devicePixelRatio || 1, 1.5)} reducedMotion="system"
          waveStyle={{ anticipation: 0.12, travel: 1.25, linger: -0.05, rimFade: 0.45, hairlineLinger: 0.12, hairlineFade: 0.4, particleLife: 0.85, particleCount: 24, amplitude: 26, lensWidth: 110, aberration: 0.55, blur: 8, blurAhead: 35, blurBehind: 65 }}
          onFinish={revealed => { if (!revealed) return; if (!opened) setOpened(true); else if (receipt) setFinished(true) }}
          className="quick-add-wave" style={{ borderRadius: 30, overflow: 'hidden', background: 'var(--card)' }}
          overlay={overlay} revealedContent={opened ? confirmation : undefined}>
          {form}
        </DistortionWave>
      </div>
    </div>
  )
}
