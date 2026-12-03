import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { Check, LoaderCircle, Trash2 } from 'lucide-react'
import type { ActionRequest } from '../store'
import { Modal } from './ui'

export default function ActionDialog({ request, onClose }: { request: ActionRequest; onClose: () => void }) {
  const formId = useId()
  const source = useRef<HTMLButtonElement>(null)
  const locked = useRef(false)
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])
  const [pending, setPending] = useState(false)
  const [done, setDone] = useState(false)
  const [finished, setFinished] = useState(false)
  const [error, setError] = useState('')
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    if (!finished) return
    const timer = setTimeout(() => closeRef.current(), 1400)
    return () => clearTimeout(timer)
  }, [finished])
  const confirm = async () => {
    if (locked.current || !ready) return
    locked.current = true
    setPending(true)
    setError('')
    try {
      const ok = await request.onConfirm()
      if (ok === false) setError('The change could not be saved. Please try again.')
      else { setDone(true); source.current?.focus() }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The change could not be saved. Please try again.')
    } finally { locked.current = false; setPending(false) }
  }
  const close = () => { if (!locked.current) onClose() }
  return <Modal open onClose={close} title={done ? request.successTitle ?? 'Done' : request.title} width="max-w-md"
    source={source} onReady={onReady} revealed={done} onFinish={() => setFinished(true)}
    revealedContent={<div className="action-dialog-success" role="status"><span className="quick-add-check !mb-2"><Check className="size-7" /></span><p className="text-lg font-medium">{request.successTitle ?? 'Done'}</p><p className="text-sm text-muted">{request.successMessage ?? 'Your changes have been saved.'}</p></div>}
    footer={<div className="flex gap-3">
      {!done && <button className="action-dialog-cancel" disabled={pending} onClick={close}>Cancel</button>}
      <button ref={source} type={done ? 'button' : 'submit'} form={done ? undefined : formId} className="quick-add-submit flex-1" disabled={pending || !ready} onClick={done ? onClose : undefined}>
        {pending ? <><LoaderCircle className="size-4 animate-spin motion-reduce:animate-none" /> Saving…</> : done ? <><Check className="size-4" /> Done</> : request.confirmLabel}
      </button>
    </div>}>
    <form id={formId} onSubmit={e => { e.preventDefault(); void confirm() }} aria-busy={pending}>
      <span className="quick-add-icon mb-4 grid size-12 place-items-center rounded-2xl">{request.destructive ? <Trash2 className="size-5" /> : <Check className="size-5" />}</span>
      <div className="text-[15px] leading-relaxed text-muted">{request.description}</div>
      {error && <p role="alert" className="mt-4 rounded-2xl bg-debit/10 p-3 text-sm text-debit">{error}</p>}
    </form>
  </Modal>
}
