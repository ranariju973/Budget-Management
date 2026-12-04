'use client';
import { useState, useEffect, useRef, type CSSProperties, type ReactNode } from 'react';

/**
 * Status Toaster: a working toast system. Each toast is its own small
 * plate lit in its status colour; new ones dismiss themselves after a
 * countdown that pauses while you hover. Use the trigger panel to try it,
 * or hide the panel and feed it your own toasts.
 * Oversight Widgets · Notifications & States
 */

export type ToastKind = 'success' | 'warning' | 'info' | 'error';

export interface ToastItem {
  /** Unique id. */
  id: string | number;
  /** Status; sets the colour and icon. */
  kind: ToastKind;
  /** First line. */
  title: string;
  /** Second line, optional. */
  body?: string;
  /** Keep it until the user closes it (no countdown). */
  persist?: boolean;
}

export interface StatusToasterProps {
  theme?: 'dark' | 'light';
  /** Any CSS colour. Recolours the trigger panel and info toasts. */
  accent?: string;
  /** Tinted toasts glow in their status colour; neutral ones stay quiet and only colour the icon. */
  variant?: 'tinted' | 'neutral';
  /** Time before a toast closes itself, in ms. */
  duration?: number;
  /** Show the trigger panel beside the toasts. Turn off to use it as a plain toast stack. */
  showControls?: boolean;
  /** Toasts to show. Omit to show samples. New ids appear at the top. */
  toasts?: ToastItem[];
  /** Most toasts on screen at once; older ones drop off. */
  max?: number;
  /** Override the status colours, e.g. `{ success: '#22c55e' }`. */
  colors?: Partial<Record<ToastKind, string>>;
  /** Called when a toast closes, by the user or by its countdown. */
  onDismiss?: (toast: ToastItem) => void;
  /** Called when the trigger panel adds a toast. */
  onTrigger?: (kind: ToastKind) => void;
  className?: string;
}

export const meta = {
  id: 'notifications-status-toaster',
  name: 'Status Toaster',
  order: 2,
  description: 'Working toast system with four statuses, each toast its own lit plate, tinted or neutral style and hover-paused auto-dismiss.',
  tags: ['toast', 'success', 'error', 'auto-dismiss'],
  size: 'm',
  accent: '#4a7dff',
  controls: {
    variant: { type: 'select', options: ['tinted', 'neutral'], default: 'tinted', description: 'Glow in the status colour, or stay quiet.' },
    duration: { type: 'number', default: 4500, min: 1500, max: 10000, step: 500, description: 'Time before a toast closes itself, in ms.' },
    showControls: { type: 'boolean', default: true, description: 'Show the trigger panel.' },
  },
  props: {
    toasts: { type: "{ id: string | number; kind: 'success' | 'warning' | 'info' | 'error'; title: string; body?: string; persist?: boolean }[]", description: 'Toasts to show. Append a toast with a new id to pop it in.' },
    max: { type: 'number', default: '4', description: 'Most toasts on screen at once.' },
    colors: { type: 'Partial<Record<ToastKind, string>>', description: 'Override the status colours. Info uses `accent` unless you set it here.' },
    onDismiss: { type: '(toast: ToastItem) => void', description: 'Called when a toast closes. Remove it from your list here.' },
    onTrigger: { type: '(kind: ToastKind) => void', description: 'Called when the demo panel adds a toast.' },
  },
  notes: [
    'In an app: set `showControls={false}`, keep a list of toasts in state, add one with a new id to show it, and remove it in `onDismiss`.',
    'Colours: success mint, warning amber, error ember, info your accent. Each toast glows in its own colour, the way status lights do.',
    'Hovering or focusing a toast pauses its countdown. Toasts marked `persist` stay until closed.',
    'The toast column announces new toasts to screen readers (polite live region).',
  ],
  example: `const [toasts, setToasts] = useState([]);
// later: setToasts((t) => [...t, { id: Date.now(), kind: 'success', title: 'Saved', body: 'All changes synced' }]);

<StatusToaster showControls={false} toasts={toasts} onDismiss={(t) => setToasts((all) => all.filter((x) => x.id !== t.id))} />`,
} as const;

const KINDS: readonly ToastKind[] = ['success', 'warning', 'info', 'error'];
const COPY: Record<ToastKind, { title: string; body: string }> = {
  success: { title: 'Payment processed', body: 'Transaction #14402 is complete.' },
  warning: { title: 'Connection unstable', body: 'Changes will sync when it recovers.' },
  info: { title: 'Update available', body: 'Version 2.1.0 is ready to install.' },
  error: { title: 'Upload failed', body: 'The file is larger than 50 MB.' },
};
const SAMPLE: ToastItem[] = (['success', 'warning', 'info'] as ToastKind[]).map((kind, i) => ({ id: `s${i}`, kind, ...COPY[kind], persist: true }));
/** Icons: Phosphor (phosphoricons.com), MIT License. Each path is labelled with its Phosphor name. */
const ICONS = { panel: 'M168,224a8,8,0,0,1-8,8H96a8,8,0,0,1,0-16h64A8,8,0,0,1,168,224ZM227.39,60.32a111.36,111.36,0,0,0-39.12-43.08,8,8,0,1,0-8.54,13.53,94.13,94.13,0,0,1,33.46,36.91,8,8,0,0,0,14.2-7.36ZM35.71,72a8,8,0,0,0,7.1-4.32A94.13,94.13,0,0,1,76.27,30.77a8,8,0,1,0-8.54-13.53A111.36,111.36,0,0,0,28.61,60.32,8,8,0,0,0,35.71,72ZM208,112a80,80,0,0,0-160,0c0,26.28-4.78,48.39-13.81,63.94A16,16,0,0,0,48,200H208a16,16,0,0,0,13.79-24.06C212.78,160.38,208,138.27,208,112Z' /* bell-simple-ringing · fill */, success: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm45.66,85.66-56,56a8,8,0,0,1-11.32,0l-24-24a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35a8,8,0,0,1,11.32,11.32Z' /* check-circle · fill */, warning: 'M236.8,188.09,149.35,36.22h0a24.76,24.76,0,0,0-42.7,0L19.2,188.09a23.51,23.51,0,0,0,0,23.72A24.35,24.35,0,0,0,40.55,224h174.9a24.35,24.35,0,0,0,21.33-12.19A23.51,23.51,0,0,0,236.8,188.09ZM120,104a8,8,0,0,1,16,0v40a8,8,0,0,1-16,0Zm8,88a12,12,0,1,1,12-12A12,12,0,0,1,128,192Z' /* warning · fill */, info: 'M128,24A104,104,0,1,0,232,128,104.11,104.11,0,0,0,128,24Zm-4,48a12,12,0,1,1-12,12A12,12,0,0,1,124,72Zm12,112a16,16,0,0,1-16-16V128a8,8,0,0,1,0-16,16,16,0,0,1,16,16v40a8,8,0,0,1,0,16Z' /* info · fill */, error: 'M227.31,80.23,175.77,28.69A16.13,16.13,0,0,0,164.45,24H91.55a16.13,16.13,0,0,0-11.32,4.69L28.69,80.23A16.13,16.13,0,0,0,24,91.55v72.9a16.13,16.13,0,0,0,4.69,11.32l51.54,51.54A16.13,16.13,0,0,0,91.55,232h72.9a16.13,16.13,0,0,0,11.32-4.69l51.54-51.54A16.13,16.13,0,0,0,232,164.45V91.55A16.13,16.13,0,0,0,227.31,80.23ZM120,80a8,8,0,0,1,16,0v56a8,8,0,0,1-16,0Zm8,104a12,12,0,1,1,12-12A12,12,0,0,1,128,184Z' /* warning-octagon · fill */, x: 'M208.49,191.51a12,12,0,0,1-17,17L128,145,64.49,208.49a12,12,0,0,1-17-17L111,128,47.51,64.49a12,12,0,0,1,17-17L128,111l63.51-63.52a12,12,0,0,1,17,17L145,128Z' /* x · bold */, plus: 'M228,128a12,12,0,0,1-12,12H140v76a12,12,0,0,1-24,0V140H40a12,12,0,0,1,0-24h76V40a12,12,0,0,1,24,0v76h76A12,12,0,0,1,228,128Z' /* plus · bold */ };
const VARIANTS = ['tinted', 'neutral'] as const;

function ToastPlate({ t, theme, hue, variant, duration, onClose }: { t: ToastItem; theme: Theme; hue: string; variant: 'tinted' | 'neutral'; duration: number; onClose: () => void }) {
  const k = KIT[theme];
  const [paused, setPaused] = useState(false);
  const [left, setLeft] = useState(duration);
  const [out, setOut] = useState(false);
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (t.persist || out) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (!pausedRef.current) setLeft((l) => l - dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [t.persist, out]);
  useEffect(() => {
    if (left <= 0 && !out) setOut(true);
  }, [left, out]);
  useEffect(() => {
    if (!out) return;
    const id = window.setTimeout(() => close.current(), 260);
    return () => window.clearTimeout(id);
  }, [out]);
  const tinted = variant === 'tinted';
  return (
    <div
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      style={{ animation: out ? 'ow-stt-out .26s ease both' : 'ow-stt-in .4s cubic-bezier(.2,.9,.3,1.2) both' }}
    >
      <Plate theme={theme} hue={hue} glow={tinted ? (t.kind === 'error' ? 0.46 : 0.38) : 0.06} radius={24} padding="16px 14px 16px 18px">
        <div role={t.kind === 'error' ? 'alert' : 'status'} style={{ display: 'flex', alignItems: 'center', gap: 11, minHeight: 22 }}>
          <Icon d={ICONS[t.kind]} size={20} color={ink(hue, theme)} />
          <span style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, letterSpacing: '-0.005em' }}>{t.title}</span>
          <button type="button" className="ow-stt-btn" onClick={() => setOut(true)} aria-label={`Dismiss ${t.title}`} style={{ display: 'grid', placeItems: 'center', width: 28, height: 28, margin: '-4px 0', flex: 'none', border: 0, borderRadius: 999, background: 'transparent', color: k.fg3, cursor: 'pointer' }}>
            <Icon d={ICONS.x} size={11} />
          </button>
        </div>
        {t.body && <div style={{ paddingLeft: 31, paddingRight: 28, marginTop: 3, fontSize: 13, color: k.fg2 }}>{t.body}</div>}
        {!t.persist && (
          <div aria-hidden style={{ position: 'absolute', left: 18, right: 18, bottom: 7, height: 2, borderRadius: 2, backgroundImage: `repeating-linear-gradient(90deg, ${k.tick} 0 2px, transparent 2px 5px)` }}>
            <div style={{ height: '100%', width: `${Math.max(0, left / duration) * 100}%`, borderRadius: 2, backgroundColor: hue, opacity: paused ? 0.5 : 0.9 }} />
          </div>
        )}
      </Plate>
    </div>
  );
}

export default function StatusToaster({
  theme = 'dark',
  accent = '#4a7dff',
  variant: variantProp = 'tinted',
  duration = 4500,
  showControls = true,
  toasts = SAMPLE,
  max = 4,
  colors,
  onDismiss,
  onTrigger,
  className,
}: StatusToasterProps) {
  const k = KIT[theme];
  const [variant, setVariant] = useState(variantProp);
  const [prevVariant, setPrevVariant] = useState(variantProp);
  if (prevVariant !== variantProp) {
    setPrevVariant(variantProp);
    setVariant(variantProp);
  }
  const [list, setList] = useState<ToastItem[]>(() => toasts.slice(-max).reverse());
  const toastsKey = JSON.stringify(toasts);
  const [prevKey, setPrevKey] = useState(toastsKey);
  if (prevKey !== toastsKey) {
    setPrevKey(toastsKey);
    setList(toasts.slice(-max).reverse());
  }
  const seq = useRef(0);
  const hues: Record<ToastKind, string> = { success: '#2fd67b', warning: '#ffb224', info: accent, error: '#ff5a1f', ...colors };
  const push = (kind: ToastKind) => {
    seq.current += 1;
    setList((l) => [{ id: `t${seq.current}`, kind, ...COPY[kind] }, ...l].slice(0, max));
    onTrigger?.(kind);
  };
  const remove = (t: ToastItem) => {
    setList((l) => l.filter((x) => x.id !== t.id));
    onDismiss?.(t);
  };
  const segBtn = (on: boolean): CSSProperties => ({ flex: 1, height: 28, padding: '0 11px', border: 0, borderRadius: 999, cursor: 'pointer', font: 'inherit', fontSize: 12, fontWeight: 600, color: on ? k.fg : k.fg3, backgroundColor: on ? k.sel : 'transparent', boxShadow: on ? (theme === 'dark' ? 'inset 0 1px 0 rgba(255,255,255,0.08)' : '0 1px 2px rgba(20,18,10,0.1)') : 'none' });

  return (
    <div className={className} style={{ display: 'grid', gridTemplateColumns: showControls ? 'repeat(auto-fit, minmax(min(250px, 100%), 1fr))' : '1fr', alignItems: 'start', gap: 14, width: '100%', maxWidth: showControls ? 640 : 380 }}>
      <style>{`@keyframes ow-stt-in{from{opacity:0;transform:translateY(-10px) scale(.97)}}
@keyframes ow-stt-out{to{opacity:0;transform:translateY(-6px) scale(.96)}}
@media (prefers-reduced-motion: reduce){[style*="ow-stt-"]{animation:none!important}}
.ow-stt-btn:focus-visible{outline:2px solid ${mix(accent, 70)};outline-offset:2px}`}</style>
      {showControls && (
        <Plate theme={theme} hue={accent} glow={list.length ? 0.2 : 0.1}>
          <Head theme={theme} hue={accent} icon={ICONS.panel} title="Toasts" />
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginTop: 20 }}>
            <span style={{ ...NUM, fontSize: 52 }}>{list.length}</span>
            <span style={{ fontSize: 15, fontWeight: 500, color: k.fg2 }}>on screen</span>
          </div>
          <div style={{ ...LABEL, color: k.fg3, marginTop: 18 }}>Trigger</div>
          <div style={{ display: 'grid', gap: 6, marginTop: 8 }}>
            {KINDS.map((kind) => (
              <button key={kind} type="button" className="ow-stt-btn" onClick={() => push(kind)} style={{ display: 'flex', alignItems: 'center', gap: 10, height: 40, padding: '0 12px', border: 0, borderRadius: 14, font: 'inherit', fontSize: 13, fontWeight: 600, color: k.fg, cursor: 'pointer', backgroundColor: k.well, boxShadow: `inset 0 0 0 1px ${k.hair}` }}>
                <Icon d={ICONS[kind]} size={17} color={ink(hues[kind], theme)} />
                {kind[0].toUpperCase() + kind.slice(1)}
                <span style={{ marginLeft: 'auto', display: 'flex', color: k.fg3 }}><Icon d={ICONS.plus} size={12} /></span>
              </button>
            ))}
          </div>
          <div style={{ ...LABEL, color: k.fg3, marginTop: 18 }}>Style</div>
          <div role="radiogroup" aria-label="Style" style={{ display: 'flex', padding: 3, gap: 2, marginTop: 8, borderRadius: 999, backgroundColor: k.well, boxShadow: `inset 0 0 0 1px ${k.hair}` }}>
            {VARIANTS.map((v) => <button key={v} type="button" role="radio" aria-checked={variant === v} className="ow-stt-btn" onClick={() => setVariant(v)} style={segBtn(variant === v)}>{v[0].toUpperCase() + v.slice(1)}</button>)}
          </div>
          <div style={{ marginTop: 12, fontSize: 12, color: k.fg3 }}>Hover a toast to pause its countdown.</div>
        </Plate>
      )}
      <div role="region" aria-live="polite" aria-label="Notifications" style={{ display: 'grid', gap: 10, alignContent: 'start' }}>
        {showControls && list.length === 0 && (
          <div style={{ padding: '28px 0', textAlign: 'center', fontSize: 13, color: k.fg3 }}>No toasts right now.</div>
        )}
        {list.map((t) => <ToastPlate key={t.id} t={t} theme={theme} hue={hues[t.kind] ?? accent} variant={variant} duration={duration} onClose={() => remove(t)} />)}
      </div>
    </div>
  );
}

/* ── Oversight kit ───────────────────────────────────────────────────────
 * The same block sits in every Oversight widget, so each widget stays one
 * file you can copy on its own. Restyle all widgets at once with CSS
 * variables on :root: --ow-font-display, --ow-font-text, --ow-font-mono.
 * ───────────────────────────────────────────────────────────────────── */
type Theme = 'dark' | 'light';
const KIT = {
  dark: {
    hi: '#1a1a1c', lo: '#0e0e0f', fg: '#f3f2ee', fg2: '#a3a29c', fg3: '#6a6964',
    hair: 'rgba(255,255,255,0.07)', tick: 'rgba(255,255,255,0.14)', well: 'rgba(255,255,255,0.05)', sel: 'rgba(255,255,255,0.1)',
    rim: 'inset 0 1px 0 rgba(255,255,255,0.09), inset 0 0 0 1px rgba(255,255,255,0.045)',
    drop: '0 40px 80px -40px rgba(0,0,0,0.9)', grain: 0.06, up: '#2fd67b', down: '#ff6a3d',
  },
  light: {
    hi: '#ffffff', lo: '#f4f3ef', fg: '#151514', fg2: '#5f5e59', fg3: '#94928b',
    hair: 'rgba(20,18,10,0.08)', tick: 'rgba(20,18,10,0.14)', well: 'rgba(20,18,10,0.045)', sel: '#ffffff',
    rim: 'inset 0 1px 0 rgba(255,255,255,0.95), inset 0 0 0 1px rgba(20,18,10,0.07)',
    drop: '0 30px 60px -32px rgba(60,40,20,0.35)', grain: 0, up: '#13a35c', down: '#e04a1c',
  },
};
const FONT = {
  display: "var(--ow-font-display, 'Funnel Display', 'Inter', system-ui, sans-serif)",
  text: "var(--ow-font-text, 'Funnel Sans', 'Inter', system-ui, sans-serif)",
  mono: "var(--ow-font-mono, 'Fragment Mono', ui-monospace, 'SF Mono', Menlo, monospace)",
};
const GRAIN = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='200' height='200'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0 0 0 .9 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")`;
/** Mix a colour into another (transparent by default), in OKLab. */
const mix = (c: string, pct: number, base = 'transparent') => `color-mix(in oklab, ${c} ${pct}%, ${base})`;
/** The hue as a readable text or icon colour on the plate. */
const ink = (c: string, theme: Theme) => (theme === 'dark' ? c : mix(c, 72, '#000'));
/** Hover and press feedback for everything clickable in a plate: a soft layer in the text colour on
 *  buttons, tabs, options and switches (and sliders marked data-ow-area), a ring around slider and switch
 *  thumbs marked data-ow-thumb, a lift on selects and text fields. Dark plates lighten, light plates
 *  tint with the text colour.
 *  Give an element data-ow-hover="off" when it draws its own hover state. */
const TAP = ':is(button,[role=button],[role=tab],[role=radio],[role=option],[role=menuitem],[role=menuitemradio],[role=checkbox],[role=switch],[role=slider][data-ow-area],[data-ow-tap],summary):not([data-ow-hover=off])';
const ON = ':not(:disabled,[aria-disabled=true])';
const FIELD = ':is(input:not([type=hidden],[type=file],[type=range],[type=checkbox],[type=radio]),textarea):not([data-ow-hover=off])';
const HOVER = `.ow-plate ${TAP}{position:relative}.ow-plate ${TAP}${ON},.ow-plate select${ON},.ow-plate [role=slider]${ON}{cursor:pointer}.ow-plate ${TAP}::after{content:'';position:absolute;inset:0;border-radius:inherit;background:currentColor;opacity:0;pointer-events:none;transition:opacity .16s ease}.ow-plate [data-ow-thumb]{position:relative;z-index:1}.ow-plate [data-ow-thumb]::after{content:'';position:absolute;inset:0;border-radius:inherit;box-shadow:0 0 0 5px currentColor;opacity:0;pointer-events:none;transition:opacity .16s ease}.ow-plate[data-ow-theme=dark] ${TAP}::after{background:#fff}.ow-plate[data-ow-theme=dark] [data-ow-thumb]::after{color:#fff}.ow-plate :is(circle,ellipse,rect,path,g)[data-ow-thumb]{transform-box:fill-box;transform-origin:center;transition:scale .2s cubic-bezier(.3,1.4,.5,1)}.ow-plate select,.ow-plate ${FIELD}{transition:background-color .16s ease,box-shadow .16s ease}@media (hover:hover){.ow-plate ${TAP}${ON}:hover::after{opacity:.08}.ow-plate :is([role=slider],[role=switch])${ON}:hover [data-ow-thumb]::after{opacity:.16}.ow-plate [role=slider]${ON}:hover :is(circle,ellipse,rect,path,g)[data-ow-thumb],.ow-plate :is(circle,ellipse,rect,path,g)[data-ow-thumb][role=slider]:hover{scale:1.15}.ow-plate select${ON}:hover{background-color:color-mix(in srgb,currentColor 12%,transparent)!important}.ow-plate ${FIELD}${ON}:not(:focus):hover{box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 32%,transparent)!important}}.ow-plate ${TAP}${ON}:active::after{opacity:.14}.ow-plate [role=slider]${ON}:active [data-ow-thumb]::after{opacity:.24}`;

function Plate({ theme, hue, glow = 0.22, maxWidth, radius = 32, padding = '22px 22px 24px', className, style, children }: {
  theme: Theme; hue: string; glow?: number; maxWidth?: number; radius?: number; padding?: string | number;
  className?: string; style?: CSSProperties; children: ReactNode;
}) {
  const k = KIT[theme];
  return (
    <div className={className ? `ow-plate ${className}` : 'ow-plate'} data-ow-theme={theme} style={{
      position: 'relative', isolation: 'isolate', overflow: 'hidden', boxSizing: 'border-box', width: '100%', maxWidth,
      borderRadius: radius, padding, color: k.fg, fontFamily: FONT.text, fontSize: 14, lineHeight: 1.4,
      backgroundColor: k.lo, backgroundImage: `linear-gradient(180deg, ${k.hi}, ${k.lo})`, boxShadow: `${k.rim}, ${k.drop}`,
      WebkitFontSmoothing: 'antialiased', ...style,
    }}>
      <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none', opacity: glow, transition: 'opacity 0.7s cubic-bezier(0.2, 0.7, 0.2, 1)', backgroundImage: `radial-gradient(130% 78% at 50% 120%, ${hue} 0%, ${mix(hue, 34)} 46%, transparent 74%)` }} />
      {k.grain > 0 && <div aria-hidden style={{ position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none', opacity: k.grain, backgroundImage: GRAIN, backgroundSize: '200px' }} />}
      <style>{HOVER}</style>
      {children}
    </div>
  );
}

const NUM: CSSProperties = { fontFamily: FONT.display, fontWeight: 600, letterSpacing: '-0.045em', lineHeight: 0.92, fontVariantNumeric: 'tabular-nums' };
const LABEL: CSSProperties = { fontSize: 11, fontWeight: 500, letterSpacing: '0.1em', textTransform: 'uppercase' };

function Icon({ d, size = 20, color = 'currentColor' }: { d: string; size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" fill={color} aria-hidden="true" style={{ flex: 'none', display: 'block' }}>
      <path d={d} />
    </svg>
  );
}

function Head({ theme, hue, icon, title, right }: { theme: Theme; hue: string; icon: string; title: ReactNode; right?: ReactNode }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', columnGap: 9, rowGap: 10, minHeight: 26 }}>
      <Icon d={icon} color={ink(hue, theme)} />
      <span style={{ fontWeight: 600, fontSize: 15, letterSpacing: '-0.01em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, maxWidth: 'calc(100% - 30px)' }}>{title}</span>
      {right != null && <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 8, color: KIT[theme].fg3, flex: 'none' }}>{right}</div>}
    </div>
  );
}
