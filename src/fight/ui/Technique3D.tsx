import { useEffect, useRef, useState } from 'react'
import { CLIP_BY_ID, clipDuration, type KeyPhase } from '../motion/clips'
import type { Overlays, Region, SceneContext, Viewer, ViewPreset, ViewerStats } from '../three/viewer'
import { Chip, Iso } from './shared'

const VIEWS: { id: ViewPreset; label: string }[] = [
  { id: 'front', label: 'חזית' },
  { id: 'rear', label: 'מאחור' },
  { id: 'left', label: 'צד שמאל' },
  { id: 'right', label: 'צד ימין' },
  { id: 'three-quarter', label: 'שלושה רבעים' },
  { id: 'overhead', label: 'מלמעלה' },
  { id: 'opponent', label: 'עין היריב' },
]
const SPEEDS = [0.25, 0.5, 0.75, 1]
const PHASE_LABEL: Record<KeyPhase, string> = {
  setup: 'הכנה',
  initiation: 'התחלה',
  extension: 'שיא / מגע',
  retraction: 'חזרה',
  reset: 'איפוס',
}
const REGIONS: { id: Region; label: string }[] = [
  { id: 'none', label: 'בלי' },
  { id: 'core', label: 'מרכז גוף' },
  { id: 'shoulders', label: 'כתפיים' },
  { id: 'hips', label: 'אגן' },
  { id: 'legs', label: 'רגליים' },
]

function prefersReducedMotion(): boolean {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

export function Technique3D({
  clipId,
  stance: initialStance,
  allowBag = true,
  defense = false,
}: {
  clipId: string
  stance: 'orthodox' | 'southpaw'
  allowBag?: boolean
  defense?: boolean
}) {
  const hostRef = useRef<HTMLDivElement>(null)
  const viewerRef = useRef<Viewer | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed' | 'lost'>('loading')
  const [time, setTime] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(prefersReducedMotion() ? 0.5 : 1)
  const [view, setView] = useState<ViewPreset>('three-quarter')
  const [stance, setStance] = useState(initialStance)
  const [context, setContext] = useState<SceneContext>(defense ? 'opponent' : 'shadow')
  const [loopPhase, setLoopPhase] = useState(false)
  const [overlays, setOverlays] = useState<Overlays>({ markers: true, centerLine: false, range: false, path: false, region: 'none' })
  const [stats, setStats] = useState<ViewerStats | null>(null)
  const [mountKey, setMountKey] = useState(0)

  const clip = CLIP_BY_ID.get(clipId)
  const duration = clip ? clipDuration(clip) : 0
  const keys = clip?.keys ?? []
  const keyIndex = Math.max(0, keys.filter((k) => k.t <= time + 0.001).length - 1)
  const currentKey = keys[keyIndex]

  useEffect(() => {
    const host = hostRef.current
    if (!host || !clip) return
    let cancelled = false
    let viewer: Viewer | null = null
    setState('loading')
    import('../three/viewer')
      .then(({ createViewer }) => {
        if (cancelled) return
        try {
          viewer = createViewer(host, {
            onTime: (t) => setTime(t),
            onContextLost: () => setState('lost'),
            reducedMotion: prefersReducedMotion(),
          })
        } catch {
          setState('failed')
          return
        }
        viewerRef.current = viewer
        viewer.setClip(clipId)
        viewer.setStance(stance)
        viewer.setContext(context)
        viewer.setOverlays(overlays)
        viewer.setSpeed(speed)
        viewer.setView(view)
        setState('ready')
      })
      .catch(() => !cancelled && setState('failed'))
    return () => {
      cancelled = true
      viewer?.dispose()
      viewerRef.current = null
    }
    // The viewer is created once per clip/mount; later changes are pushed through effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipId, mountKey])

  useEffect(() => viewerRef.current?.setStance(stance), [stance])
  useEffect(() => viewerRef.current?.setContext(context), [context])
  useEffect(() => viewerRef.current?.setOverlays(overlays), [overlays])
  useEffect(() => viewerRef.current?.setSpeed(speed), [speed])
  useEffect(() => {
    const v = viewerRef.current
    if (!v) return
    if (loopPhase && keys.length > 1) {
      const a = keys[Math.min(keyIndex, keys.length - 2)]
      const b = keys[Math.min(keyIndex, keys.length - 2) + 1]
      if (a && b) v.setLoop({ from: a.t, to: b.t })
    } else v.setLoop(null)
    // keyIndex is captured when the loop is switched on, not on every frame.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loopPhase])

  useEffect(() => {
    if (state !== 'ready') return
    const id = window.setInterval(() => setStats(viewerRef.current?.stats() ?? null), 1000)
    return () => window.clearInterval(id)
  }, [state])

  if (!clip) {
    return <p className="rounded-2xl border border-line p-4 text-sm text-muted">אין עדיין הדגמת תנועה לטכניקה הזו. השיעור הכתוב זמין למטה.</p>
  }

  const togglePlay = () => {
    const v = viewerRef.current
    if (!v) return
    if (v.isPlaying()) {
      v.pause()
      setPlaying(false)
    } else {
      v.play()
      setPlaying(true)
    }
  }
  const seek = (t: number) => {
    viewerRef.current?.pause()
    setPlaying(false)
    viewerRef.current?.setTime(t)
    setTime(t)
  }
  const stepKey = (dir: 1 | -1) => {
    const target = dir > 0 ? keys.find((k) => k.t > time + 0.001) : [...keys].reverse().find((k) => k.t < time - 0.001)
    seek(target ? target.t : dir > 0 ? duration : 0)
  }
  const toggle = (key: keyof Omit<Overlays, 'region'>) => setOverlays((o) => ({ ...o, [key]: !o[key] }))

  return (
    <div className="space-y-3">
      <div className="relative overflow-hidden rounded-3xl border border-line bg-[#14100e]" style={{ height: 'min(62vh, 420px)' }}>
        <div ref={hostRef} className="absolute inset-0" key={mountKey} />
        {state === 'loading' ? <p className="absolute inset-x-0 top-1/2 text-center text-sm text-muted">טוען מודל…</p> : null}
        {state === 'failed' || state === 'lost' ? (
          <div className="absolute inset-0 grid place-items-center p-6 text-center">
            <div>
              <p className="font-bold">התלת־ממד לא זמין כרגע במכשיר הזה.</p>
              <p className="mt-1 text-sm text-muted">השיעור הכתוב והטיימר ממשיכים לעבוד כרגיל.</p>
              {state === 'lost' ? (
                <button type="button" className="mt-3 min-h-12 rounded-full border border-line px-4 text-sm font-bold" onClick={() => setMountKey((k) => k + 1)}>
                  טעינה מחדש
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
        <span className="pointer-events-none absolute start-3 top-3 rounded-full bg-black/50 px-2.5 py-1 text-[11px] font-bold text-white">
          מודל תרגול זמני · {stance === 'orthodox' ? 'אורתודוקס' : 'סאות׳פאו'}
        </span>
      </div>

      <div className="rounded-2xl border border-line p-3" aria-live="polite">
        <p className="text-sm font-bold fa-gold">
          {currentKey?.phase ? PHASE_LABEL[currentKey.phase] : ''} · <Iso>{time.toFixed(2)}s</Iso>
        </p>
        <p className="mt-1 text-[15px] leading-relaxed">{currentKey?.cue}</p>
      </div>

      <div className="flex items-center gap-2">
        <button type="button" onClick={() => stepKey(-1)} className="fa-tap rounded-full border border-line text-lg" aria-label="תנוחת מפתח קודמת">
          <span aria-hidden="true">⏮</span>
        </button>
        <button type="button" onClick={togglePlay} className="fa-tap flex-1 rounded-full bg-accent px-4 font-extrabold text-accent-ink" aria-label={playing ? 'השהה הדגמה' : 'נגן הדגמה'}>
          {playing ? 'השהה' : 'נגן'}
        </button>
        <button type="button" onClick={() => stepKey(1)} className="fa-tap rounded-full border border-line text-lg" aria-label="תנוחת מפתח הבאה">
          <span aria-hidden="true">⏭</span>
        </button>
      </div>
      <input
        type="range"
        min={0}
        max={duration}
        step={0.01}
        value={Math.min(time, duration)}
        onChange={(e) => seek(Number(e.target.value))}
        aria-label="ציר זמן ההדגמה"
        className="h-12 w-full accent-[var(--app-accent)]"
        dir="ltr"
      />
      <div className="flex flex-wrap gap-2" role="group" aria-label="מהירות">
        {SPEEDS.map((s) => (
          <Chip key={s} active={speed === s} onClick={() => setSpeed(s)} label={`מהירות ${s}`}>
            <Iso>{`${s}×`}</Iso>
          </Chip>
        ))}
        <Chip active={loopPhase} onClick={() => setLoopPhase((v) => !v)}>
          לולאה על השלב
        </Chip>
      </div>

      <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4" role="group" aria-label="זווית מצלמה">
        {VIEWS.map((v) => (
          <Chip
            key={v.id}
            active={view === v.id}
            onClick={() => {
              setView(v.id)
              viewerRef.current?.setView(v.id)
            }}
          >
            <span className="whitespace-nowrap">{v.label}</span>
          </Chip>
        ))}
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="עמידה והקשר">
        <Chip active={stance === 'orthodox'} onClick={() => setStance('orthodox')}>
          אורתודוקס
        </Chip>
        <Chip active={stance === 'southpaw'} onClick={() => setStance('southpaw')}>
          סאות׳פאו
        </Chip>
        <Chip active={context === 'shadow'} onClick={() => setContext('shadow')}>
          צל
        </Chip>
        {allowBag ? (
          <Chip active={context === 'bag'} onClick={() => setContext('bag')}>
            שק
          </Chip>
        ) : null}
        <Chip active={context === 'opponent'} onClick={() => setContext('opponent')}>
          יריב וירטואלי
        </Chip>
      </div>

      <details className="rounded-2xl border border-line p-3">
        <summary className="min-h-12 cursor-pointer content-center text-sm font-bold">שכבות עזר</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          <Chip active={overlays.markers} onClick={() => toggle('markers')}>
            סימוני רגליים
          </Chip>
          <Chip active={overlays.centerLine} onClick={() => toggle('centerLine')}>
            קו מרכז
          </Chip>
          <Chip active={overlays.range} onClick={() => toggle('range')}>
            טווח
          </Chip>
          <Chip active={overlays.path} onClick={() => toggle('path')}>
            מסלול כפפות
          </Chip>
        </div>
        <p className="mt-3 text-sm font-bold">הדגשת אזור (המחשה בלבד, לא מדידת הפעלת שריר)</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {REGIONS.map((r) => (
            <Chip key={r.id} active={overlays.region === r.id} onClick={() => setOverlays((o) => ({ ...o, region: r.id }))}>
              {r.label}
            </Chip>
          ))}
        </div>
      </details>

      <p className="text-xs leading-relaxed text-muted">
        מודל תרגול זמני שנבנה כאן מאפס (שלד עם 17 עצמות ו־IK). הצגה תקינה איננה אישור מקצועי של הטכניקה.
        {stats && stats.fps ? (
          <>
            {' '}
            מדידה במכשיר הזה: <Iso>{`${stats.fps} FPS · ${stats.frameMs} ms · ${stats.triangles} tris · load ${stats.loadMs} ms`}</Iso>
            {stats.shadows ? '' : ' · צללים כובו לשיפור ביצועים'}
          </>
        ) : null}
      </p>
    </div>
  )
}
