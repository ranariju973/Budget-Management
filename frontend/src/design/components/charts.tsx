import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ArrowUpRight } from 'lucide-react'
import { categoryMeta, fmt, CURRENCY } from '../data'
import { cx } from './ui'

import { todayIndia } from '../../services/financeService'

type Pt = { date?: string; label: string; value: number; tip?: string }

function useSelection(data: Pt[]) {
  const [day,setDay]=useState(todayIndia);
  const [selected,setSelected]=useState<string|null>(null);
  const keys=data.map(d=>d.date||d.label).join('|');
  useEffect(()=>{setSelected(null)},[keys]);
  useEffect(()=>{const refresh=()=>setDay(todayIndia());const timer=setInterval(refresh,1000);window.addEventListener('focus',refresh);document.addEventListener('visibilitychange',refresh);return()=>{clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}},[]);
  const current=data.findIndex(d=>d.date===day);
  const fallback=current>=0?current:Math.max(0,data.length-1);
  const index=data.findIndex(d=>(d.date||d.label)===selected);
  return [index>=0?index:fallback,(i:number|null)=>setSelected(i===null?null:data[i]?.date||data[i]?.label||null)] as const;
}

const share = (data: Pt[], i: number) => {
  const total = data.reduce((s, d) => s + d.value, 0)
  return total ? `${((data[i].value / total) * 100).toFixed(1)}%` : undefined
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null)
  const [w, setW] = useState(0)
  useEffect(() => {
    if (!ref.current) return
    const ro = new ResizeObserver(([e]) => setW(e.contentRect.width))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  return [ref, w] as const
}

function Tip({ value, tip, light, badge }: { value: number; tip?: string; light?: boolean; badge?: string }) {
  const [int, dec] = fmt(value).split('.')
  return (
    <div className={cx('relative whitespace-nowrap rounded-[18px] px-4 py-3 shadow-xl', light ? 'bg-white text-[#0f0d0c]' : 'bg-[#0f0d0c] text-white')}>
      <div className="flex items-center gap-2">
        <span className="text-xl font-medium tracking-[-0.03em] tabular-nums">
          {CURRENCY}
          {int}
          <span className="opacity-45">.{dec}</span>
        </span>
        {badge && (
          <span className={cx('inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-medium', light ? 'bg-[#0f0d0c] text-white' : 'bg-white text-[#0f0d0c]')}>
            <ArrowUpRight className="size-3" />
            {badge}
          </span>
        )}
      </div>
      {tip && <p className="mt-0.5 text-xs opacity-60">for {tip}</p>}
      <span className={cx('absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 rounded-[2px]', light ? 'bg-white' : 'bg-[#0f0d0c]')} />
    </div>
  )
}

/** Line + area chart. `tone="light"` is for use on the ember gradient. */
export function WaveChart({ data, height = 200, tone = 'light', ticks = 6 }: { data: Pt[]; height?: number; tone?: 'light' | 'ember'; ticks?: number }) {
  const [ref, w] = useWidth<HTMLDivElement>()
  const [idx, setActive] = useSelection(data)
  const max = Math.max(...data.map((d) => d.value), 1)
  const top = 24
  const x = (i: number) => (data.length < 2 ? w / 2 : (i / (data.length - 1)) * w)
  const y = (v: number) => top + (1 - v / max) * (height - top - 6)
  const line = data.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ')
  const light = tone === 'light'
  const stroke = light ? 'rgba(255,255,255,0.9)' : '#e2490d'
  const gid = useId().replaceAll(':','')
  const step = Math.max(1, Math.ceil(data.length / ticks))

  return (
    <div className="min-w-0" data-chart="wave">
      {data[idx] && <div className="mb-5 flex min-h-20 justify-center" data-chart-summary><Tip value={data[idx].value} tip={data[idx].tip} light={light} badge={share(data,idx)} /></div>}
      <div
        ref={ref}
        className="relative cursor-crosshair" tabIndex={0} role="group" aria-label="Daily trend chart"
        onPointerDown={e=>{const r=e.currentTarget.getBoundingClientRect();setActive(Math.max(0,Math.min(data.length-1,Math.round(((e.clientX-r.left)/r.width)*(data.length-1)))))}}
        onKeyDown={e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();setActive(Math.max(0,Math.min(data.length-1,idx+(e.key==='ArrowRight'?1:-1))))}}}
        style={{ height }}
        onMouseMove={(e) => {
          const r = e.currentTarget.getBoundingClientRect()
          setActive(Math.max(0, Math.min(data.length - 1, Math.round(((e.clientX - r.left) / r.width) * (data.length - 1)))))
        }}
        onMouseLeave={() => setActive(null)}
      >
        {w > 0 && data.length > 0 && (
          <>
            <svg width={w} height={height} className="absolute inset-0 overflow-visible">
              <defs>
                <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor={light ? '#fff' : '#ea580c'} stopOpacity={light ? 0.28 : 0.22} />
                  <stop offset="1" stopColor={light ? '#fff' : '#ea580c'} stopOpacity="0" />
                </linearGradient>
              </defs>
              <path d={`${line} L${w},${height} L0,${height} Z`} fill={`url(#${gid})`} />
              <path d={line} fill="none" stroke={stroke} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              <line x1={x(idx)} x2={x(idx)} y1={y(data[idx].value)} y2={height} stroke={stroke} strokeOpacity={0.35} strokeDasharray="3 4" />
              <circle cx={x(idx)} cy={y(data[idx].value)} r={7} fill={light ? '#fff' : '#0f0d0c'} fillOpacity={0.25} />
              <circle cx={x(idx)} cy={y(data[idx].value)} r={3.5} fill={light ? '#fff' : '#0f0d0c'} />
            </svg>

          </>
        )}
      </div>
      <div className={cx('mt-3 flex justify-between text-xs', light ? 'text-white/70' : 'text-muted')}>
        {data
          .filter((_, i) => i % step === 0)
          .map((d) => (
            <span key={d.label}>{d.label}</span>
          ))}
      </div>
    </div>
  )
}

function niceMax(v: number) {
  if (v <= 0) return 100
  const p = Math.pow(10, Math.floor(Math.log10(v)))
  const n = v / p
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p
}
const short = (v: number) => (v >= 1000 ? `${(v / 1000).toFixed(v % 1000 ? 1 : 0)}k` : `${Math.round(v)}`)

/** Thin-bar column chart in the style of the reference overview. */
export function BarsChart({ data, height = 220, labelEvery = 5 }: { data: Pt[]; height?: number; labelEvery?: number }) {
  const [idx, setActive] = useSelection(data)
  const top = niceMax(Math.max(...data.map((d) => d.value)))
  const ticks = [1, 0.75, 0.5, 0.25]
  return (
    <div className="min-w-0" data-chart="bars">
      {data[idx] && <div className="mb-5 flex min-h-20 justify-center" data-chart-summary><Tip value={data[idx].value} tip={data[idx].tip} badge={share(data,idx)} /></div>}
      <div className="flex gap-3">
      <div className="flex flex-col justify-between pb-7 text-[11px] text-muted tabular-nums" style={{ height: height + 28 }}>
        {ticks.map((t) => (
          <span key={t}>{short(top * t)}</span>
        ))}
        <span>0</span>
      </div>
      <div className="relative flex-1">
        <div className="flex items-end" style={{ height }} onMouseLeave={() => setActive(null)}>
          {data.map((d, i) => {
            const h = Math.max(3, (d.value / top) * height)
            const near = Math.abs(i - idx)
            return (
              <div key={i} className="relative flex h-full flex-1 cursor-pointer items-end justify-center" onMouseEnter={() => setActive(i)} onPointerDown={() => setActive(i)} tabIndex={0} role="button" aria-label={`${d.tip || d.label}: ${CURRENCY}${fmt(d.value)}`} onFocus={()=>setActive(i)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setActive(i)}}}>
                <div
                  className={cx('w-[3px] rounded-full transition-all duration-200 sm:w-1', near === 0 ? 'bg-ink' : near === 1 ? 'bg-ink/45' : 'bg-bar')}
                  style={{ height: h }}
                />
                {i === idx && (
                  <>
                    <span className="absolute size-2.5 rounded-full border-2 border-card bg-ink" style={{ bottom: h - 5 }} />

                  </>
                )}
              </div>
            )
          })}
        </div>
        <div className="mt-3 flex text-[11px] text-muted">
          {data.map((d, i) => (
            <span key={i} className="flex-1 text-center">
              {i % labelEvery === 0 ? d.label : ''}
            </span>
          ))}
        </div>
      </div>
      </div>
    </div>
  )
}

/** Glassy category bubbles with a pie wedge showing each share. */
export function Bubbles({ data }: { data: { name: string; value: number }[] }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1
  const maxV = Math.max(...data.map((d) => d.value), 1)
  const offsets = [0, 34, -18, 26, -30, 12, -8, 30, -22]
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-1 gap-y-2 py-2 md:gap-x-3">
      {data.slice(0, 8).map((d, i) => {
        const pct = (d.value / total) * 100
        const size = 96 + Math.sqrt(d.value / maxV) * 118
        const { icon: Icon } = categoryMeta(d.name)
        const hot = i === 0
        return (
          <div
            key={d.name}
            className="animate-rise relative grid shrink-0 place-items-center rounded-full border border-white/25 text-center text-white transition hover:scale-[1.04]"
            style={{
              width: size,
              height: size,
              marginTop: offsets[i % offsets.length],
              animationDelay: `${i * 60}ms`,
              background: `conic-gradient(${hot ? 'rgba(255,170,40,.9)' : 'rgba(255,255,255,.38)'} 0 ${pct}%, rgba(255,255,255,.1) ${pct}% 100%)`,
              boxShadow: hot ? '0 0 50px rgba(255,150,40,.45), inset 0 0 30px rgba(255,255,255,.15)' : 'inset 0 0 30px rgba(255,255,255,.12)',
            }}
          >
            <div className="absolute inset-[3px] rounded-full bg-[radial-gradient(circle_at_50%_40%,rgba(255,255,255,.18),rgba(200,60,10,.25))] backdrop-blur-[2px]" />
            <div className="relative px-3">
              <Icon className="mx-auto size-5" strokeWidth={1.6} />
              <p className="mt-1 text-[11px] leading-tight text-white/85 md:text-xs">{d.name}</p>
              <p className="text-[15px] font-semibold tabular-nums">{pct.toFixed(1)}%</p>
            </div>
          </div>
        )
      })}
    </div>
  )
}
