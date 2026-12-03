import { lazy, Suspense, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, m, useReducedMotion } from 'framer-motion'
import { ArrowDownRight, ArrowUpRight, X, type LucideIcon } from 'lucide-react'
import { CURRENCY, categoryMeta, fmt, fmtWhen, isCredit, type Tx } from '../data'

const WaveSurface = lazy(() => import('./waves').then(module => ({ default: module.WaveSurface })))

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

export function Logo({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} fill="currentColor" aria-hidden>
      <path d="M3 27 14.5 5h6L9 27z" />
      <path d="M15.5 27 22 14.5h6L21.5 27z" opacity=".55" />
    </svg>
  )
}

export function Money({
  value,
  sign = false,
  countUp = false,
  className = '',
  dim = 'opacity-40',
}: {
  value: number
  countUp?: boolean
  sign?: boolean
  className?: string
  dim?: string
}) {
  const reduceMotion = useReducedMotion()
  const [amount, setAmount] = useState(countUp && !reduceMotion ? 0 : value)
  const shown = useRef(amount)
  useEffect(() => {
    if (!countUp || reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      shown.current = value
      return
    }
    const from = shown.current
    if (from === value) return
    const start = performance.now()
    let frame = requestAnimationFrame(function step(now) {
      const fraction = Math.min(1, (now - start) / 700)
      shown.current = fraction === 1 ? value : from + (value - from) * (1 - (1 - fraction) ** 3)
      setAmount(shown.current)
      if (fraction < 1) frame = requestAnimationFrame(step)
    })
    return () => cancelAnimationFrame(frame)
  }, [countUp, reduceMotion, value])
  const display = countUp && !reduceMotion ? amount : value
  const [int, dec] = fmt(Math.abs(display)).split('.')
  const s = display < 0 ? '−' : sign ? '+' : ''
  return (
    <span className={cx('tabular-nums whitespace-nowrap', className)}>
      {s}
      {CURRENCY}
      {int}
      <span className={dim}>.{dec}</span>
    </span>
  )
}

export function Card({ className = '', children }: { className?: string; children: ReactNode }) {
  return <div className={cx('min-w-0 rounded-[28px] border border-line/70 bg-card p-5 md:p-7', className)}>{children}</div>
}

export function CardHeader({ title, action, sub }: { title: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-5 flex items-start justify-between gap-4">
      <div>
        <h3 className="text-[19px] font-medium tracking-[-0.02em] md:text-[21px]">{title}</h3>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  )
}

export function LinkBtn({ children, onClick }: { children: ReactNode; onClick?: () => void }) {
  return (
    <button onClick={onClick} className="shrink-0 text-sm text-muted transition hover:text-ink">
      {children}
    </button>
  )
}

export function Delta({ value, upIsGood = true, suffix = 'from last month', light = false }: { value: number; upIsGood?: boolean; suffix?: string; light?: boolean }) {
  const up = value >= 0
  const good = up === upIsGood
  const Icon = up ? ArrowUpRight : ArrowDownRight
  return (
    <span className="inline-flex items-center gap-1 text-[13px]">
      <span className={cx('inline-flex items-center gap-0.5 font-medium', light ? 'text-white' : good ? 'text-credit' : 'text-debit')}>
        <Icon className="size-3.5" strokeWidth={2.2} />
        {Math.abs(value).toFixed(2)}%
      </span>
      {suffix && <span className={light ? 'text-white/70' : 'text-muted'}>{suffix}</span>}
    </span>
  )
}

export function GlassPill({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-sm text-white/90 backdrop-blur', className)}>{children}</span>
}

export function CatIcon({ name, className = '' }: { name: string; className?: string }) {
  const { icon: Icon } = categoryMeta(name)
  return (
    <span className={cx('grid size-11 shrink-0 place-items-center rounded-full bg-soft text-ink/80', className)}>
      <Icon className="size-[18px]" strokeWidth={1.7} />
    </span>
  )
}

export function Avatar({ name, size = 'size-11', className = '' }: { name: string; size?: string; className?: string }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
  let h = 0
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360
  return (
    <span
      className={cx('grid shrink-0 place-items-center rounded-full text-[13px] font-semibold text-white ring-2 ring-card', size, className)}
      style={{ background: `linear-gradient(140deg, hsl(${(h % 40) + 5} 85% 55%), hsl(${(h % 30) + 350} 75% 32%))` }}
    >
      {initials}
    </span>
  )
}

const TYPE_PILL: Record<Tx['type'], [string, string]> = {
  income: ['Income', 'bg-credit/10 text-credit'],
  expense: ['Expense', 'bg-debit/10 text-debit'],
  borrowed: ['Borrowed', 'bg-ember-500/12 text-ember-600'],
  lent: ['Lent', 'bg-ink/[0.06] text-ink/70'],
}
export function TypePill({ type }: { type: Tx['type'] }) {
  const [label, cls] = TYPE_PILL[type]
  return <span className={cx('rounded-full px-3 py-1 text-xs font-medium', cls)}>{label}</span>
}

export function TxRow({ tx, actions, showType = true }: { tx: Tx; actions?: ReactNode; showType?: boolean }) {
  const credit = tx.repayment || isCredit(tx.type)
  return (
    <div className="group flex items-center gap-3 rounded-[20px] px-2 py-2.5 transition hover:bg-soft md:gap-4 md:px-3">
      {tx.person ? <Avatar name={tx.person} /> : <CatIcon name={tx.category} />}
      <div className="min-w-0 flex-1">
        <p className="truncate text-[15px] font-medium tracking-[-0.01em]">{tx.title}</p>
        <p className="mt-0.5 truncate text-[13px] text-muted">
          {fmtWhen(tx.date)}
          {!tx.recordId && tx.status === 'pending' && !tx.repayment && <span> · Pending sync</span>}
          <span className="hidden sm:inline"> · {tx.category}</span>
        </p>
      </div>
      {showType && (
        <span className="hidden md:block">
          {tx.repayment ? <span className="rounded-full bg-credit/10 px-3 py-1 text-xs text-credit">Repayment</span> : <TypePill type={tx.type} />}
        </span>
      )}
      <Money value={credit ? tx.amount : -tx.amount} sign className={cx('shrink-0 text-right text-[15px] font-medium sm:w-24 md:w-28', credit ? 'text-credit' : 'text-debit')} dim="opacity-60" />
      {actions && <div className="flex items-center gap-1 md:opacity-0 md:transition md:group-hover:opacity-100">{actions}</div>}
    </div>
  )
}

export function IconBtn({ icon: Icon, label, onClick, type = 'button', tone = 'default' }: { icon: LucideIcon; label: string; onClick?: React.MouseEventHandler<HTMLButtonElement>; type?: 'button' | 'submit'; tone?: 'default' | 'danger' }) {
  return (
    <button
      onClick={onClick}
      type={type}
      aria-label={label}
      title={label}
      className={cx('grid size-9 place-items-center rounded-full transition', tone === 'danger' ? 'text-muted hover:bg-debit/10 hover:text-debit' : 'text-muted hover:bg-card hover:text-ink')}
    >
      <Icon className="size-4" strokeWidth={1.8} />
    </button>
  )
}

export const inputCls =
  'w-full rounded-2xl border border-line bg-soft px-4 py-3 text-[15px] text-ink outline-none transition placeholder:text-muted/70 focus:border-ink/30 focus:bg-card'

export function Field({ label, children, className = '' }: { label: string; children: ReactNode; className?: string }) {
  return (
    <label className={cx('block', className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-muted">{label}</span>
      {children}
    </label>
  )
}

export function PrimaryBtn({ children, onClick, type = 'button', className = '', disabled }: { children: ReactNode; onClick?: () => void; type?: 'button' | 'submit'; className?: string; disabled?: boolean }) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={cx('primary-action inline-flex items-center justify-center gap-2 rounded-full bg-ember px-5 py-3 text-[15px] font-medium text-white transition hover:opacity-85 active:scale-[0.98] disabled:opacity-40', className)}
    >
      {children}
    </button>
  )
}

export function Chips<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  const id = useId()
  const reduced = useReducedMotion()
  return (
    <div className="no-scrollbar flex gap-1 overflow-x-auto rounded-full bg-soft p-1">
      {options.map((o) => (
        <button
          key={o.value}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('relative isolate shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors', value === o.value ? 'text-card' : 'text-muted hover:text-ink')}
        >
          {value === o.value && <m.span aria-hidden className="absolute inset-0 -z-10 rounded-full bg-ink" layoutId={id} transition={{ duration: reduced ? 0 : 0.22, ease: 'easeOut' }} />}
          {o.label}
        </button>
      ))}
    </div>
  )
}

type ModalProps = {
  open: boolean; onClose: () => void; title: string; children: ReactNode; width?: string;
  footer?: ReactNode; revealedContent?: ReactNode; revealed?: boolean;
  source?: { current: HTMLElement | null }; onFinish?: () => void; onReady?: () => void;
}
export function Modal({ open, width = 'max-w-lg', ...props }: ModalProps) {
  const reduced = useReducedMotion()
  return <AnimatePresence>{open && <m.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: reduced ? 0 : .16 }}
    className="fixed inset-0 z-50 flex items-end justify-center bg-ember-950/50 p-3 pb-[calc(.75rem+var(--safe-bottom))] pt-[calc(.75rem+var(--safe-top))] backdrop-blur-[6px] sm:items-center"
    onMouseDown={e => { if (e.target === e.currentTarget) props.onClose() }}>
    <ModalBody {...props} width={width} />
  </m.div>}</AnimatePresence>
}
function ModalBody({ onClose, title, children, width, footer, revealedContent, revealed, source, onFinish, onReady }: Omit<ModalProps, 'open'>) {
  const dialog = useRef<HTMLDivElement>(null)
  const [trigger] = useState(() => document.activeElement)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    dialog.current?.focus()
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
      if (e.key !== 'Tab') return
      const controls = Array.from(dialog.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex="0"]') ?? [])
        .filter(el => el.getClientRects().length && !el.closest('[inert], [aria-hidden="true"]'))
      const first = controls[0], last = controls[controls.length - 1]
      if (!first) { e.preventDefault(); return }
      if (e.shiftKey && (document.activeElement === first || document.activeElement === dialog.current)) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && (document.activeElement === last || document.activeElement === dialog.current)) { e.preventDefault(); first.focus() }
    }
    window.addEventListener('keydown', key)
    return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', key); if (previous?.isConnected) previous.focus() }
  }, [])
  return <div ref={dialog} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} className={cx('quick-add-dialog max-h-full w-full overflow-y-auto rounded-[30px] outline-none', width)}>
    <Suspense fallback={<div className="quick-add-view action-dialog-view" role="status">Opening…</div>}>
    <WaveSurface openingSource={trigger} source={source} revealed={revealed} onFinish={onFinish} onReady={onReady}
      revealedContent={revealedContent && <div className="quick-add-view action-dialog-view">{revealedContent}</div>}
      overlay={<><div className="quick-add-header flex items-center justify-between gap-3"><h2 className="quick-add-title">{title}</h2>
        <button onClick={onClose} aria-label="Close" className="grid size-10 shrink-0 place-items-center rounded-full text-muted"><X className="size-4" /></button></div>
        {footer && <div className="quick-add-footer">{footer}</div>}</>}>
      <div className={cx('quick-add-view action-dialog-view', !footer && 'action-dialog-no-footer')}>{children}</div>
    </WaveSurface>
    </Suspense>
  </div>
}

export function TransactionRows({ rows, freshId, actions, showType = true }: { rows: Tx[]; freshId?: string; actions?: (tx: Tx) => ReactNode; showType?: boolean }) {
  const reduced = useReducedMotion()
  return (
    <div className="-mx-2 space-y-0.5">
      <AnimatePresence initial={true}>
        {rows.map((tx, index) => (
          <m.div key={tx.id}
            className={cx(freshId === tx.id && 'finance-fresh rounded-[20px]', freshId === tx.id && (tx.repayment || isCredit(tx.type) ? 'finance-fresh-credit' : 'finance-fresh-debit'))}
            initial={reduced ? false : { opacity: 0, y: 9 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduced ? { opacity: 0, transition: { duration: 0 } } : { opacity: 0, x: -18, height: 0, overflow: 'hidden', transition: { duration: 0.18 } }}
            transition={{ duration: reduced ? 0 : 0.22, delay: reduced ? 0 : Math.min(index, 10) * 0.03 }}
          >
            <TxRow tx={tx} actions={actions?.(tx)} showType={showType} />
          </m.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

export function TransactionSkeleton({ count = 4 }: { count?: number }) {
  return <div role="status" aria-label="Loading transactions" className="-mx-2 space-y-0.5">
    {Array.from({ length: count }, (_, i) => (
      <div key={i} aria-hidden className="flex min-h-16 items-center gap-3 px-2 py-2.5">
        <span className="finance-skeleton size-11 shrink-0 rounded-full" />
        <div className="flex-1 space-y-2">
          <span className="finance-skeleton block h-3 w-2/5 rounded-full" />
          <span className="finance-skeleton block h-2.5 w-1/4 rounded-full" />
        </div>
        <span className="finance-skeleton h-3 w-16 rounded-full" />
      </div>
    ))}
  </div>
}

export function Empty({ icon: Icon, title, text }: { icon: LucideIcon; title: string; text: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-14 text-center">
      <span className="grid size-14 place-items-center rounded-full bg-soft text-muted">
        <Icon className="size-6" strokeWidth={1.6} />
      </span>
      <p className="mt-4 font-medium">{title}</p>
      <p className="mt-1 max-w-xs text-sm text-muted">{text}</p>
    </div>
  )
}
