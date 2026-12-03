import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { DistortionWave, snapshot, type CaptureRequest, type DistortionWaveHandle, type Palette, type WaveStyleInput } from 'distortion-waves'

// The same burgundy, red, orange and peach stops as the site's bg-ember.
export const EMBER_PALETTE: Palette = {
  colors: [[90, 0, 0], [161, 14, 3], [220, 66, 12], [238, 122, 47], [245, 191, 140]],
  ahead: [245, 191, 140], behind: [220, 66, 12],
}
export const WAVE_STYLE: WaveStyleInput = {
  anticipation: .12, travel: 1.25, linger: -.05, rimFade: .45,
  hairlineLinger: .12, hairlineFade: .4, particleLife: .85, particleCount: 24,
  amplitude: 26, lensWidth: 110, aberration: .22, blur: 8, blurAhead: 35, blurBehind: 65,
}

// Tailwind's zero-width solid borders must be explicit in the snapshot.
// Otherwise the capture's clean document supplies medium-width borders.
export async function captureEntry({ element, slot, width, height, scale, background, ignore }: CaptureRequest) {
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

export function WaveSurface({ children, overlay, revealedContent, revealed = false, source, onFinish, onReady, openingSource }: {
  openingSource?: Element | null; children: ReactNode; overlay?: ReactNode; revealedContent?: ReactNode;
  revealed?: boolean; source?: { current: HTMLElement | null }; onFinish?: () => void; onReady?: () => void;
}) {
  const wave = useRef<DistortionWaveHandle>(null)
  const [opened, setOpened] = useState(false)
  const [trigger] = useState(() => openingSource ?? document.activeElement)
  useEffect(() => {
    let cancelled = false
    const frame = requestAnimationFrame(async () => {
      await wave.current?.prepare()
      if (cancelled) return
      const box = wave.current?.element?.getBoundingClientRect()
      const from = trigger?.getBoundingClientRect()
      wave.current?.play({ source: box && from ? {
        x: Math.max(0, Math.min(box.width - 32, from.left + from.width / 2 - box.left - 16)),
        y: Math.max(0, Math.min(box.height - 32, from.top + from.height / 2 - box.top - 16)), w: 32, h: 32,
      } : undefined })
    })
    return () => { cancelled = true; cancelAnimationFrame(frame) }
  }, [trigger])
  useLayoutEffect(() => { if (opened) wave.current?.reset() }, [opened])
  useEffect(() => { if (opened) onReady?.() }, [opened, onReady])
  return <DistortionWave ref={wave} type={opened ? 'vertical' : 'center'} source={source}
    revealed={opened ? revealed : undefined} revealedContent={opened ? revealedContent : undefined}
    overlay={overlay} capture={captureEntry} palette={EMBER_PALETTE} waveStyle={WAVE_STYLE}
    reducedMotion="system" resolution={Math.min(window.devicePixelRatio || 1, 1.5)}
    style={{ borderRadius: 30, overflow: 'hidden', background: 'var(--card)' }}
    onFinish={done => { if (!done) return; if (!opened) setOpened(true); else if (revealed) onFinish?.() }}>
    {children}
  </DistortionWave>
}
