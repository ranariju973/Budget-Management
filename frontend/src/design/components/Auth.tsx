import { useState, type FormEvent } from 'react'
import Loader from '../../components/common/Loader'
import { ArrowRight, Eye, EyeOff, Users } from 'lucide-react'
import hero from '../assets/hero-claw.png'

import { Avatar, Field, Logo, cx, inputCls } from './ui'

// On mobile the form sits directly on the ember gradient, so inputs become glass.
const field = cx(inputCls, 'max-md:border-white/25 max-md:bg-white/15 max-md:text-white max-md:placeholder:text-white/60 max-md:focus:border-white/50 max-md:focus:bg-white/20')

export function GoogleMark({ className = 'size-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  )
}

function Promo({ compact = false }: { compact?: boolean }) {
  return (
    <div className={cx('relative h-full overflow-hidden', !compact && 'bg-ember')}>
      <img src={hero} alt="Robotic claw holding a black FinKart card" className={cx('absolute inset-0 h-full w-full object-cover', compact ? 'object-[50%_20%] [mask-image:linear-gradient(to_bottom,black_55%,transparent)]' : 'object-top')} />
      {!compact && <div className="absolute inset-0 bg-gradient-to-b from-transparent via-[#e2490d]/10 to-[#ee7a2f]/95" />}
      <div className="relative flex h-full flex-col justify-between p-6 pt-[calc(1.5rem+var(--safe-top))] text-white md:p-10">
        <div className="flex items-center gap-2">
          <Logo className="size-7" />
          <span className="text-xl font-semibold tracking-[-0.04em]">FinKart</span>
        </div>
        <div>
          <h2 className={cx('text-sheen font-semibold leading-[0.92] tracking-[-0.06em]', compact ? 'text-4xl' : 'text-6xl xl:text-7xl')}>
            Modern tools
            <br />
            for modern
            <br />
            budgets
          </h2>
          {!compact && (
            <div className="mt-8 flex flex-wrap gap-2">
              {['Monthly goals', 'Split with friends', 'Borrow & lend', 'Analytics'].map((t) => (
                <span key={t} className="glass rounded-full px-4 py-2 text-sm">
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default function Auth({
  mode,
  setMode,
  onAuth,
  onGoogle,
}: {
  mode: 'login' | 'signup'
  setMode: (m: 'login' | 'signup') => void
  onAuth: (u: { name: string; email: string; password: string }) => void
  onGoogle: () => void
}) {
  const signup = mode === 'signup'
  const ease = 'transition-transform duration-[800ms] ease-[cubic-bezier(.75,0,.2,1)]'
  return (
    <div className="bg-ember min-h-screen md:p-4">
      <div className="relative mx-auto min-h-dvh max-w-[1400px] overflow-hidden bg-transparent md:min-h-[calc(100vh-32px)] md:rounded-[32px] md:bg-card md:shadow-2xl md:shadow-black/30">
        <div className={cx('absolute inset-y-0 left-0 hidden w-1/2 md:block', ease, signup ? 'translate-x-0' : 'translate-x-full')}>
          <Promo />
        </div>
        <div className={cx('flex min-h-[inherit] flex-col md:absolute md:inset-y-0 md:left-0 md:w-1/2', ease, signup ? 'md:translate-x-full' : 'md:translate-x-0')}>
          <div className="h-[calc(16rem+var(--safe-top))] md:hidden">
            <Promo compact />
          </div>
          <div className="flex flex-1 items-center justify-center px-4 pb-[calc(2.5rem+var(--safe-bottom))] pt-4 md:px-12 md:py-10">
            <AuthForm key={mode} signup={signup} onAuth={onAuth} onGoogle={onGoogle} onSwitch={() => setMode(signup ? 'login' : 'signup')} />
          </div>
        </div>
      </div>
    </div>
  )
}

function AuthForm({ signup, onAuth, onGoogle, onSwitch }: { signup: boolean; onAuth: (u: { name: string; email: string; password: string }) => void; onGoogle: () => void; onSwitch: () => void }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [show, setShow] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (signup && !name.trim()) return setError('Please enter your name.')
    if (!/^\S+@\S+\.\S+$/.test(email)) return setError('Enter a valid email address.')
    if (busy) return
    if (signup && password.length < 8) return setError('Password must be at least 8 characters.')
    if (!password) return setError('Enter your password.')
    setError(''); setBusy(true)
    const fallback = email.split('@')[0].replace(/[._-]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
    try { await onAuth({ name: signup ? name.trim() : fallback, email, password }) } catch (e: any) { setError(e.response?.data?.message || e.message) } finally { setBusy(false) }
  }
  return (
    <div className="animate-rise w-full max-w-[400px] [animation-delay:250ms]">
      <span className="bg-ember hidden size-12 place-items-center rounded-2xl text-white md:grid">
        <Logo className="size-6" />
      </span>
      <h1 className="mt-2 text-[40px] font-semibold leading-none tracking-[-0.05em] max-md:text-white md:mt-6">{signup ? 'Create your account' : 'Welcome back'}</h1>
      <p className="mt-3 text-muted max-md:text-white/75">{signup ? 'Start budgeting in under a minute.' : 'Sign in to see your balance and recent activity.'}</p>

      <button onClick={onGoogle} type="button" className="mt-8 flex h-12 w-full items-center justify-center gap-3 rounded-full border border-line bg-card text-[15px] font-medium shadow-[0_4px_4px_0_rgba(0,0,0,0.25)] transition hover:bg-soft max-md:border-transparent max-md:bg-white max-md:text-[#0f0d0c]">
        <GoogleMark /> {signup ? 'Sign up with Google' : 'Continue with Google'}
      </button>
      <div className="my-6 flex items-center gap-3 text-xs text-muted max-md:text-white/70">
        <span className="h-px flex-1 bg-line max-md:bg-white/25" /> or with email <span className="h-px flex-1 bg-line max-md:bg-white/25" />
      </div>
      <form onSubmit={submit} className="space-y-4 max-md:[&_label>span]:text-white/80" noValidate>
        {signup && (
          <Field label="Full name">
            <input className={field} value={name} onChange={(e) => setName(e.target.value)} placeholder="Nixtio Harper" autoComplete="name" />
          </Field>
        )}
        <Field label="Email">
          <input className={field} type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" />
        </Field>
        <Field label="Password">
          <div className="relative">
            <input className={cx(field, 'pr-12')} type={show ? 'text' : 'password'} value={password} onChange={(e) => setPassword(e.target.value)} placeholder={signup ? 'At least 8 characters' : 'Your password'} autoComplete={signup ? 'new-password' : 'current-password'} />
            <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-muted hover:text-ink max-md:text-white/70">
              {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </button>
          </div>
        </Field>
        {error && <p role="alert" className="text-sm text-debit max-md:text-amber-200">{error}</p>}
        <div className="flex gap-2 pt-2">
          <button disabled={busy} type="submit" className="h-12 flex-1 rounded-full bg-ink shadow-[0_4px_4px_0_rgba(0,0,0,0.25)] text-[15px] font-medium text-card transition hover:opacity-85">
            {busy ? <Loader label={signup ? 'Creating account' : 'Signing in'} /> : signup ? 'Create account' : 'Sign in'}
          </button>
          <button disabled={busy} type="submit" aria-label="Continue" className="bg-ember grid size-12 place-items-center rounded-full text-white max-md:!bg-white max-md:text-ember-600">
            <ArrowRight className="size-5" stroke="var(--color-white)" />
          </button>
        </div>
      </form>
      <p className="mt-8 text-center text-sm text-muted max-md:text-white/75">
        {signup ? 'Already have an account?' : 'New to FinKart?'}{' '}
        <button onClick={onSwitch} className="font-medium text-ink underline-offset-4 hover:underline max-md:text-white">
          {signup ? 'Sign in' : 'Create an account'}
        </button>
      </p>
    </div>
  )
}

export function OAuthCallback() {
  return (
    <div className="bg-ember grid min-h-screen place-items-center p-4 text-white">
      <div className="glass animate-rise w-full max-w-sm rounded-[30px] p-8 text-center">
        <span className="mx-auto grid size-14 place-items-center rounded-full bg-white">
          <GoogleMark className="size-6" />
        </span>
        <h1 className="mt-6 text-2xl font-semibold tracking-[-0.03em]">Signing you in</h1>
        <p className="mt-2 text-sm text-white/75">Completing Google authentication…</p>
        <div className="mt-6"><Loader variant="grid" label="Completing Google authentication" /></div>
      </div>
    </div>
  )
}

export function JoinInvite({ code, onJoin, onDecline, busy, signedIn }: { code: string; onJoin: () => void; onDecline: () => void; busy?: boolean; signedIn?: boolean }) {
  const name = 'a FinKart group'
  const members: string[] = []
  return (
    <div className="bg-ember grid min-h-screen place-items-center p-4">
      <div className="animate-rise w-full max-w-md rounded-[32px] bg-card p-8 text-ink shadow-2xl shadow-black/30">
        <span className="bg-ember grid size-12 place-items-center rounded-2xl text-white">
          <Users className="size-5" />
        </span>
        <p className="mt-6 text-sm text-muted">You've been invited to split expenses in</p>
        <h1 className="mt-1 text-4xl font-semibold tracking-[-0.05em]">{name}</h1>
        <div className="mt-6 flex items-center gap-3">
          <div className="flex -space-x-2">
            {members.map((m) => (
              <Avatar key={m} name={m} size="size-9" />
            ))}
          </div>
          <span className="text-sm text-muted">Sign in to join with your own account</span>
        </div>
        <p className="mt-6 rounded-2xl bg-soft px-4 py-3 text-sm">
          Invite code <span className="break-all font-semibold">{code}</span>
        </p>
        <div className="mt-6 flex gap-2">
          <button onClick={onDecline} className="h-12 flex-1 rounded-full bg-soft font-medium">
            Not now
          </button>
          <button disabled={busy} onClick={onJoin} className="h-12 flex-1 rounded-full bg-ink font-medium text-card">
            {busy ? 'Joining…' : signedIn ? 'Join group' : 'Sign in to join'}
          </button>
        </div>
      </div>
    </div>
  )
}
