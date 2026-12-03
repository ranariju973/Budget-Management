import toast from 'react-hot-toast'
import { nativeAvailable, nativeRequest } from '../../../services/nativeBridge'
import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, Check, Copy, Link2, Plus, UserPlus, Users } from 'lucide-react'
import { fmtWhen, groupBalances, settleSuggestions, type Group } from '../../data'
import { useStore } from '../../store'
import { GlassStack, Hero, HeroBtn, Overlap } from '../layout'
import { Avatar, Card, CardHeader, Empty, Field, Modal, Money, PrimaryBtn, cx, inputCls } from '../ui'

export default function Split({ joinCode }: { joinCode?: string }) {
  const { groups, setGroups, join: joinAccount } = useStore()
  const [activeId, setActiveId] = useState(groups[0]?.id)
  const [modal, setModal] = useState<'create' | 'join' | null>(null)
  const active = groups.find((g) => g.id === activeId) ?? groups[0]
  const totals = groups.reduce(
    (acc, g) => {
      const v = groupBalances(g).You ?? 0
      v > 0 ? (acc.owed += v) : (acc.owe -= v)
      return acc
    },
    { owed: 0, owe: 0 },
  )

  const join = async (code: string) => joinAccount(code)
  useEffect(() => {
    if (joinCode) join(joinCode)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      <Hero
        eyebrow="Shared expenses with friends, flatmates and trips"
        title="Split"
        showMonth={false}
        right={
          <GlassStack>
            <div className="grid grid-cols-2 divide-x divide-white/20">
              <div className="pr-4">
                <p className="text-sm text-white/75">You are owed</p>
                <Money value={totals.owed} className="mt-2 block text-3xl font-medium tracking-[-0.04em] md:text-4xl" dim="text-white/50" />
              </div>
              <div className="pl-5">
                <p className="text-sm text-white/75">You owe</p>
                <Money value={totals.owe} className="mt-2 block text-3xl font-medium tracking-[-0.04em] md:text-4xl" dim="text-white/50" />
              </div>
            </div>
            <p className="mt-4 text-xs text-white/70">
              Across {groups.length} {groups.length === 1 ? 'group' : 'groups'}
            </p>
          </GlassStack>
        }
      >
        <div className="mt-8 flex flex-wrap gap-2">
          <HeroBtn icon={Plus} onClick={() => setModal('create')}>
            Create group
          </HeroBtn>
          <HeroBtn icon={Link2} onClick={() => setModal('join')}>
            Join group
          </HeroBtn>
        </div>
      </Hero>

      <Overlap>
        <div className="grid gap-3 xl:grid-cols-12">
          <div className="space-y-3 xl:col-span-4">
            {groups.map((g) => {
              const v = groupBalances(g).You ?? 0
              const total = g.expenses.reduce((s, e) => s + e.amount, 0)
              const on = g.id === active?.id
              return (
                <button key={g.id} onClick={() => setActiveId(g.id)} className="block w-full text-left">
                  <Card className={cx('transition', on ? '!border-ink ring-1 ring-ink' : 'hover:-translate-y-0.5')}>
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-lg font-medium tracking-[-0.02em]">{g.name}</p>
                        <p className="text-sm text-muted">
                          {g.members.length} members · <Money value={total} dim="" /> total
                        </p>
                      </div>
                      {on && <span className="rounded-full bg-ink px-2.5 py-1 text-[11px] font-medium text-card">Open</span>}
                    </div>
                    <div className="mt-6 flex items-end justify-between">
                      <div className="flex -space-x-2">
                        {g.members.map((m) => (
                          <Avatar key={m} name={m === 'You' ? 'You Me' : m} size="size-9" />
                        ))}
                      </div>
                      <div className="text-right">
                        <p className="text-xs text-muted">{Math.abs(v) < 0.01 ? 'Settled' : v > 0 ? 'You are owed' : 'You owe'}</p>
                        <Money value={Math.abs(v)} className={cx('text-lg font-medium', v > 0.01 ? 'text-credit' : v < -0.01 ? 'text-debit' : 'text-muted')} />
                      </div>
                    </div>
                  </Card>
                </button>
              )
            })}
          </div>
          <div className="xl:col-span-8">{active ? <GroupDetail key={active.id} group={active} /> : <Card><Empty icon={Users} title="No groups yet" text="Create a group or join one with an invite code." /></Card>}</div>
        </div>
      </Overlap>

      <Modal open={modal === 'create'} onClose={() => setModal(null)} title="Create group">
        <CreateForm
          onDone={async (g) => {
            const saved = await setGroups((a) => [...a, g])
            if (saved) { setActiveId(g.id); setModal(null) }
          }}
        />
      </Modal>
      <Modal open={modal === 'join'} onClose={() => setModal(null)} title="Join group">
        <JoinForm
          onDone={async (code) => { if (await join(code)) setModal(null) }}
        />
      </Modal>
    </>
  )
}

function GroupDetail({ group }: { group: Group }) {
  const { setGroups, requestAction } = useStore()
  const [title, setTitle] = useState('')
  const [amount, setAmount] = useState('')
  const [paidBy, setPaidBy] = useState('You')
  const [copied, setCopied] = useState(false)
  const net = groupBalances(group)
  const plan = settleSuggestions(net)
  const link = `${nativeAvailable() ? 'https://finkert.vercel.app' : location.origin}/join/${group.code}`
  const share = async () => {
    try {
      if (nativeAvailable()) await nativeRequest('/native/share', 'POST', { message: link });
      else { await navigator.clipboard.writeText(link); setCopied(true); setTimeout(() => setCopied(false), 1600); }
    } catch { toast.error('Could not share the invitation. Try again.'); }
  }
  const update = (fn: (g: Group) => Group) => setGroups((a) => a.map((g) => (g.id === group.id ? fn(g) : g)))

  const addExpense = async (e: FormEvent) => {
    e.preventDefault()
    const v = parseFloat(amount)
    if (!(v > 0) || !title.trim()) return
    const saved = await update((g) => ({ ...g, expenses: [{ id: `e${Date.now()}`, title: title.trim(), amount: v, paidBy, date: new Date().toISOString() }, ...g.expenses] }))
    if (!saved) return
    setTitle('')
    setAmount('')
  }

  return (
    <div className="space-y-3">
      <Card>
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-3xl font-semibold tracking-[-0.04em]">{group.name}</h2>
            <p className="mt-1 text-sm text-muted">Invite code · <span className="break-all font-medium text-ink">{group.code}</span></p>
          </div>
          <button
            onClick={share}
            className="inline-flex items-center gap-2 self-start rounded-full bg-soft px-4 py-2.5 text-sm font-medium transition hover:bg-ink hover:text-card"
          >
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
            {copied ? 'Link copied' : nativeAvailable() ? 'Share invite link' : 'Copy invite link'}
          </button>
        </div>
        <div className="mt-6 flex flex-wrap items-center gap-2">
          {group.members.map((m) => (
            <span key={m} className="inline-flex items-center gap-2 rounded-full bg-soft py-1 pl-1 pr-3 text-sm">
              <Avatar name={m === 'You' ? 'You Me' : m} size="size-7" className="!ring-0 text-[10px]" />
              {m}
            </span>
          ))}
          <button onClick={share} className="flex items-center gap-2 rounded-full border border-dashed border-line px-3 py-2 text-sm">
            Invite member <UserPlus className="size-3.5" />
          </button>
        </div>
      </Card>

      <div className="grid gap-3 lg:grid-cols-2">
        <Card>
          <CardHeader title="Balances" sub="Split equally between members" />
          <div className="space-y-2">
            {group.members.map((m) => {
              const v = net[m] ?? 0
              return (
                <div key={m} className="flex items-center gap-3">
                  <Avatar name={m === 'You' ? 'You Me' : m} size="size-9" />
                  <span className="flex-1 text-[15px]">{m}</span>
                  <Money value={v} sign className={cx('font-medium', v > 0.01 ? 'text-credit' : v < -0.01 ? 'text-debit' : 'text-muted')} />
                </div>
              )
            })}
          </div>
          <div className="mt-6 border-t border-line pt-5">
            <p className="mb-3 text-sm font-medium">Settle up</p>
            {plan.length ? (
              <div className="space-y-2">
                {plan.map((s, i) => (
                  <div key={i} className="flex items-center gap-2 rounded-[18px] bg-soft p-3 text-sm">
                    <span className="font-medium">{s.from}</span>
                    <ArrowRight className="size-3.5 text-muted" />
                    <span className="flex-1 truncate font-medium">{s.to}</span>
                    <Money value={s.amount} className="font-medium" />
                    <button
                      onClick={() => requestAction({ title: 'Settle group?', description: 'Settle the entire group and close its current balance?', confirmLabel: 'Settle group', successTitle: 'Group settled', onConfirm: () => update((g) => ({ ...g, settlements: [...g.settlements, { ...s, date: new Date().toISOString() }] })) })}
                      className="rounded-full bg-ink px-3 py-1.5 text-xs font-medium text-card transition hover:opacity-85"
                    >
                      Settle group
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="flex items-center gap-2 text-sm text-credit">
                <Check className="size-4" /> Everyone is settled up.
              </p>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader title="Add shared expense" />
          <form onSubmit={addExpense} className="space-y-3">
            <input className={inputCls} placeholder="What was it?" value={title} onChange={(e) => setTitle(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              <input className={inputCls} inputMode="decimal" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} />
              <select className={inputCls} value={paidBy} onChange={(e) => setPaidBy(e.target.value)} aria-label="Paid by">
                {group.members.map((m) => (
                  <option key={m} value={m}>
                    Paid by {m}
                  </option>
                ))}
              </select>
            </div>
            <PrimaryBtn type="submit" className="w-full" disabled={!(parseFloat(amount) > 0) || !title.trim()}>
              <Plus className="size-4" /> Add expense
            </PrimaryBtn>
          </form>
          <div className="mt-6 space-y-1 border-t border-line pt-4">
            {[...group.expenses.map((e) => ({ ...e, kind: 'expense' as const })), ...group.settlements.map((s, i) => ({ id: `s${i}`, title: `${s.from} paid ${s.to}`, amount: s.amount, paidBy: s.from, date: s.date, kind: 'settle' as const }))]
              .sort((a, b) => +new Date(b.date) - +new Date(a.date))
              .map((e) => (
                <div key={e.id} className="flex items-center gap-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-medium">{e.title}</p>
                    <p className="text-xs text-muted">
                      {e.kind === 'settle' ? 'Settlement' : `Paid by ${e.paidBy}`} · {fmtWhen(e.date)}
                    </p>
                  </div>
                  <Money value={e.amount} className={cx('text-[15px] font-medium', e.kind === 'settle' && 'text-credit')} />
                </div>
              ))}
          </div>
        </Card>
      </div>
    </div>
  )
}

function CreateForm({ onDone }: { onDone: (g: Group) => void }) {
  const [name, setName] = useState('')
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        onDone({ id: crypto.randomUUID(), name: name.trim(), code: '', members: ['You'], expenses: [], settlements: [] })
      }}
    >
      <Field label="Group name">
        <input autoFocus className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ski weekend" />
      </Field>
      <p className="rounded-2xl bg-soft px-4 py-3 text-sm text-muted">Share the invitation after creating your group. Each member joins with their own FinKart account.</p>
      <PrimaryBtn type="submit" className="w-full" disabled={!name.trim()}>
        Create group
      </PrimaryBtn>
    </form>
  )
}

function JoinForm({ onDone }: { onDone: (code: string) => void }) {
  const [code, setCode] = useState('')
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault()
        if (code.trim()) onDone(code)
      }}
    >
      <Field label="Invite code or link">
        <input autoFocus className={inputCls} value={code} onChange={(e) => setCode(e.target.value.split('join=').pop() ?? '')} placeholder="Paste an invite code or link" />
      </Field>
      <PrimaryBtn type="submit" className="w-full" disabled={!code.trim()}>
        Join group
      </PrimaryBtn>
    </form>
  )
}
