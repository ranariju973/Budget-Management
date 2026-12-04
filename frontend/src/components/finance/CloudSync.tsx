import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { Cloud, CloudUpload, CloudOff, Check, AlertTriangle, X } from 'lucide-react';
import { nativeAvailable, nativeRequest } from '../../services/nativeBridge';
import { getOutboxStatus, processOfflineQueue, retryOutbox, resolveOutbox, running } from '../../services/syncService';

export default function CloudSync() {
  const [status,setStatus] = useState<any>({entries:[],online:navigator.onLine});
  const [open,setOpen] = useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  useEffect(()=>{if(!open)return;const previous=document.body.style.overflow;document.body.style.overflow='hidden';const escape=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};window.addEventListener('keydown',escape);return()=>{document.body.style.overflow=previous;window.removeEventListener('keydown',escape);trigger.current?.focus();};},[open]);
  const [error,setError] = useState('');
  const [saved,setSaved] = useState(false);
  useEffect(() => {
    let active=true, previousPending=0, signature='', confirmed=''; let savedTimer:ReturnType<typeof setTimeout>;
    const refresh=async () => {
      try {
        const next=nativeAvailable() ? await nativeRequest('/native/status') : {...getOutboxStatus(),online:navigator.onLine,syncing:running};
        if(!active)return;
        const pending=next.entries.filter((e:any)=>e.state!=='synced').length;
        const confirmation=nativeAvailable()?next.entries.filter((e:any)=>e.state==='synced').map((e:any)=>e.id).join(','):String(next.lastSynced||'');
        if(confirmed!==confirmation && previousPending>0 && pending===0 && next.online && !next.expired) {setSaved(true);clearTimeout(savedTimer);savedTimer=setTimeout(()=>setSaved(false),3500);}
        confirmed=confirmation;
        const pendingChanged=previousPending!==pending;
        previousPending=pending;
        if(pendingChanged) window.dispatchEvent(new Event('finance-synced'));
        const key=JSON.stringify(next);
        if(signature!==key){const changed=signature!==''; signature=key;setStatus(next);if(changed)window.dispatchEvent(new Event('outbox-changed'));}
      }catch{/* Retain the last known queue while the bridge is unavailable. */}
    };
    void refresh();
    const timer=setInterval(refresh,1500);
    const retryTimer=setInterval(()=>{if(!nativeAvailable() && document.visibilityState==='visible')void processOfflineQueue();},30000);
    const resume=()=>{if(!nativeAvailable())void processOfflineQueue();void refresh();};
    window.addEventListener('online',resume);window.addEventListener('offline',refresh);window.addEventListener('finance-synced',refresh);window.addEventListener('focus',resume);
    return()=>{active=false;clearInterval(timer);clearInterval(retryTimer);clearTimeout(savedTimer);window.removeEventListener('online',resume);window.removeEventListener('offline',refresh);window.removeEventListener('finance-synced',refresh);window.removeEventListener('focus',resume);};
  },[]);
  const entries=status.entries.filter((e:any)=>e.state!=='synced');
  const failed=entries.some((e:any)=>['failed','conflict'].includes(e.state));
  const title=status.expired?'Sign in to sync':failed?'Needs review':!status.online?'Waiting for connection':status.syncing?'Syncing to cloud':entries.length?'Saved on this phone':saved?'Saved to cloud':'Cloud sync';
  const Icon=failed||status.expired?AlertTriangle:!status.online?CloudOff:status.syncing?CloudUpload:saved?Check:Cloud;
  const act=async (fn:()=>Promise<any>)=>{setError('');try{await fn();setStatus(nativeAvailable()?await nativeRequest('/native/status'):{...getOutboxStatus(),online:navigator.onLine,syncing:running});window.dispatchEvent(new Event('outbox-changed'));window.dispatchEvent(new Event('finance-synced'));}catch(e:any){setError(e.message||'Please try again');}};
  return <>
    <button ref={trigger} className="glass relative grid size-10 shrink-0 place-items-center rounded-full" onClick={()=>setOpen(true)} aria-label={title} title={title}>
      <Icon className={status.syncing?'size-5 cloud-upload':'size-5'} />
      {!!entries.length&&<span className="absolute -right-1 -top-1 rounded-full bg-amber-200 px-1 text-[10px] font-semibold text-amber-950">{entries.length}</span>}
      <span className="sr-only" aria-live="polite">{title}</span>
    </button>
    {open&&createPortal(<div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/40 px-3 pb-[calc(1rem+var(--safe-bottom))] pt-[calc(1rem+var(--safe-top))] text-ink backdrop-blur-sm" onClick={()=>setOpen(false)}>
      <section role="dialog" aria-modal="true" aria-label="Cloud sync details" className="w-full max-w-md rounded-3xl bg-card p-5 shadow-2xl" onClick={e=>e.stopPropagation()}>
        <div className="flex items-center justify-between"><h2 className="text-lg font-semibold">{title}</h2><button aria-label="Close sync details" onClick={()=>setOpen(false)}><X/></button></div>
        <p className="mt-2 text-sm opacity-75">{entries.length ? `${entries.length} changes saved on this device. They remain here until confirmed by the cloud.` : 'No pending changes on this device.'}</p>
        {status.expired&&<p className="mt-3">Sign in again with this account to upload your saved changes.</p>}
        {status.legacyCount>0&&<p className="mt-3 text-sm">{status.legacyCount} older entries are preserved. Open the original app to sync them.</p>}
        {entries.map((e:any)=>{const row=e.payload||e.data||{};const current=e.current||row.__result?.current;return <div key={e.id} className="mt-3 rounded-2xl bg-black/5 p-3 text-sm">
          <strong>{row.title||row.personName||row.__base?.title||'Entry'}</strong><p>{e.state}{e.error?`: ${e.error}`:''}</p>
          {e.state==='failed'&&<button className="mt-2 underline" onClick={()=>act(()=>nativeAvailable()?nativeRequest('/native/resolve','POST',{id:e.id,keep:false}):Promise.resolve(resolveOutbox(e.id,false,0)))}>Discard saved change</button>}
          {e.state==='conflict'&&<><p className="mt-2">Your change: {row.__method||e.method} · {row.amount??row.__base?.amount}</p><p>Cloud: {current ? `${current.title||current.personName||current.person_name} · ${current.amount}`:'Entry deleted'}</p>
            <button className="mt-2 underline" onClick={()=>act(()=>nativeAvailable()?nativeRequest('/native/resolve','POST',{id:e.id,keep:false}):Promise.resolve(resolveOutbox(e.id,false,0)))}>Keep cloud version</button>
            {current&&<button className="ml-4 mt-2 underline" onClick={()=>act(()=>nativeAvailable()?nativeRequest('/native/resolve','POST',{id:e.id,keep:true,revision:current.revision}):Promise.resolve(resolveOutbox(e.id,true,current.revision)))}>Apply my change</button>}
          </>}
        </div>;})}
        {error&&<p role="alert" className="mt-3 text-red-600">{error}</p>}
        {!!entries.length&&!status.expired&&<button className="mt-4 rounded-full bg-orange-700 px-5 py-2 text-white" onClick={()=>act(()=>nativeAvailable()?nativeRequest('/native/retry','POST'):Promise.resolve(retryOutbox()))}>Retry sync</button>}
      </section>
    </div>,document.body)}
  </>;
}
