import { useState } from 'react'
import { MUSCLES, type Muscle } from '../data/exercises'
import { useI18n } from '../i18n/I18nProvider'

type View = 'front' | 'back'

interface Region {
  muscle: Muscle
  /** Shape drawn on the schematic body. */
  shape: { cx: number; cy: number; rx: number; ry: number }
}

const FRONT: Region[] = [
  { muscle: 'shoulders', shape: { cx: 38, cy: 72, rx: 9, ry: 7 } },
  { muscle: 'shoulders', shape: { cx: 82, cy: 72, rx: 9, ry: 7 } },
  { muscle: 'chest', shape: { cx: 50, cy: 82, rx: 10, ry: 8 } },
  { muscle: 'chest', shape: { cx: 70, cy: 82, rx: 10, ry: 8 } },
  { muscle: 'biceps', shape: { cx: 32, cy: 96, rx: 7, ry: 14 } },
  { muscle: 'biceps', shape: { cx: 88, cy: 96, rx: 7, ry: 14 } },
  { muscle: 'abs', shape: { cx: 60, cy: 110, rx: 11, ry: 18 } },
  { muscle: 'forearms', shape: { cx: 28, cy: 125, rx: 6, ry: 15 } },
  { muscle: 'forearms', shape: { cx: 92, cy: 125, rx: 6, ry: 15 } },
  { muscle: 'quads', shape: { cx: 50, cy: 165, rx: 9, ry: 26 } },
  { muscle: 'quads', shape: { cx: 70, cy: 165, rx: 9, ry: 26 } },
  { muscle: 'calves', shape: { cx: 50, cy: 215, rx: 6, ry: 16 } },
  { muscle: 'calves', shape: { cx: 70, cy: 215, rx: 6, ry: 16 } },
]

const BACK: Region[] = [
  { muscle: 'shoulders', shape: { cx: 38, cy: 72, rx: 9, ry: 7 } },
  { muscle: 'shoulders', shape: { cx: 82, cy: 72, rx: 9, ry: 7 } },
  { muscle: 'back', shape: { cx: 50, cy: 88, rx: 11, ry: 15 } },
  { muscle: 'back', shape: { cx: 70, cy: 88, rx: 11, ry: 15 } },
  { muscle: 'triceps', shape: { cx: 32, cy: 100, rx: 7, ry: 13 } },
  { muscle: 'triceps', shape: { cx: 88, cy: 100, rx: 7, ry: 13 } },
  { muscle: 'forearms', shape: { cx: 28, cy: 125, rx: 6, ry: 15 } },
  { muscle: 'forearms', shape: { cx: 92, cy: 125, rx: 6, ry: 15 } },
  { muscle: 'glutes', shape: { cx: 52, cy: 136, rx: 9, ry: 9 } },
  { muscle: 'glutes', shape: { cx: 68, cy: 136, rx: 9, ry: 9 } },
  { muscle: 'hamstrings', shape: { cx: 50, cy: 167, rx: 9, ry: 25 } },
  { muscle: 'hamstrings', shape: { cx: 70, cy: 167, rx: 9, ry: 25 } },
  { muscle: 'calves', shape: { cx: 50, cy: 214, rx: 6, ry: 16 } },
  { muscle: 'calves', shape: { cx: 70, cy: 214, rx: 6, ry: 16 } },
]

/**
 * Stylised, clickable body used to filter the library. It is a schematic, not
 * anatomy art: every region maps to a real library muscle id.
 */
export function MuscleMap({
  counts,
  selected,
  onSelect,
}: {
  counts: Record<Muscle, number>
  selected: Muscle | 'all'
  onSelect: (muscle: Muscle | 'all') => void
}) {
  const { t, language } = useI18n()
  const [view, setView] = useState<View>('front')
  const regions = view === 'front' ? FRONT : BACK
  const max = Math.max(1, ...Object.values(counts))

  return (
    <section className="card mt-3 overflow-hidden p-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wide text-muted">
          {t.features.library.mapHint}
        </p>
        <div className="flex rounded-full border border-line bg-bg/60 p-0.5">
          {(['front', 'back'] as View[]).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={view === option}
              onClick={() => setView(option)}
              className={`rounded-full px-2.5 py-1 text-[10px] font-bold transition ${
                view === option ? 'bg-accent text-accent-ink' : 'text-muted'
              }`}
            >
              {option === 'front' ? t.features.library.musclesFront : t.features.library.musclesBack}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-2 flex items-center gap-3">
        <svg
          viewBox="0 0 120 240"
          role="img"
          aria-label={view === 'front' ? t.features.library.musclesFront : t.features.library.musclesBack}
          className="h-52 w-auto shrink-0"
        >
          <g fill="var(--app-surface)" stroke="var(--app-line)" strokeWidth="1.5">
            <circle cx="60" cy="50" r="11" />
            <rect x="44" y="63" width="32" height="72" rx="12" />
            <rect x="30" y="66" width="10" height="70" rx="5" />
            <rect x="80" y="66" width="10" height="70" rx="5" />
            <rect x="45" y="132" width="13" height="90" rx="6" />
            <rect x="62" y="132" width="13" height="90" rx="6" />
          </g>
          {regions.map((region, index) => {
            const active = selected === region.muscle
            const ratio = counts[region.muscle] / max
            return (
              <ellipse
                key={`${region.muscle}-${index}`}
                cx={region.shape.cx}
                cy={region.shape.cy}
                rx={region.shape.rx}
                ry={region.shape.ry}
                fill={active ? 'var(--app-accent)' : 'var(--app-accent-soft)'}
                fillOpacity={active ? 1 : 0.35 + ratio * 0.65}
                stroke={active ? 'var(--app-accent)' : 'transparent'}
                strokeWidth="1.5"
                className="cursor-pointer transition-all duration-200"
                onClick={() => onSelect(active ? 'all' : region.muscle)}
              >
                <title>
                  {language === 'he'
                    ? (MUSCLES.find((entry) => entry.id === region.muscle)?.he ?? '')
                    : (MUSCLES.find((entry) => entry.id === region.muscle)?.en ?? '')}
                </title>
              </ellipse>
            )
          })}
        </svg>

        <div className="min-w-0 flex-1">
          {selected === 'all' ? (
            <p className="text-[11px] leading-relaxed text-muted">{t.features.library.noMuscle}</p>
          ) : (
            <button
              type="button"
              onClick={() => onSelect('all')}
              className="chip"
            >
              {language === 'he'
                ? (MUSCLES.find((entry) => entry.id === selected)?.he ?? selected)
                : (MUSCLES.find((entry) => entry.id === selected)?.en ?? selected)}
              <span aria-hidden="true">×</span>
            </button>
          )}
          <div className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1">
            {MUSCLES.slice(0, 8).map((entry) => (
              <button
                key={entry.id}
                type="button"
                onClick={() => onSelect(selected === entry.id ? 'all' : entry.id)}
                className={`truncate text-start text-[10px] font-semibold ${
                  selected === entry.id ? 'text-accent' : 'text-muted'
                }`}
              >
                {language === 'he' ? entry.he : entry.en}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
