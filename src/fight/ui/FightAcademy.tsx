import { readLocation } from '../../navigation'
import { navigate } from '../../navigation'
import { go } from './shared'
import { TodayScreen } from './TodayScreen'
import { SetupScreen } from './SetupScreen'
import { SessionScreen } from './SessionScreen'
import { LearnScreen, TechniqueScreen } from './LearnScreen'
import { TrainScreen } from './TrainScreen'
import { ChallengesScreen } from './ChallengesScreen'
import { FightProgressScreen } from './FightProgressScreen'
import { DownloadsScreen } from './DownloadsScreen'

const TABS = [
  { path: '', label: 'היום' },
  { path: 'learn', label: 'לימוד' },
  { path: 'train', label: 'אימון' },
  { path: 'challenges', label: 'אתגרים' },
  { path: 'progress', label: 'התקדמות' },
  { path: 'downloads', label: 'הורדות' },
] as const

export function FightAcademy() {
  const { segments } = readLocation()
  const page = segments[1] ?? ''
  const param = segments[2]

  if (page === 'session') {
    return (
      <div className="fa-theme min-h-dvh">
        <SessionScreen />
      </div>
    )
  }

  let body
  if (page === 'setup') body = <SetupScreen />
  else if (page === 'learn' && param) body = <TechniqueScreen id={decodeURIComponent(param)} />
  else if (page === 'learn') body = <LearnScreen />
  else if (page === 'train') body = <TrainScreen />
  else if (page === 'challenges') body = <ChallengesScreen />
  else if (page === 'progress') body = <FightProgressScreen />
  else if (page === 'downloads') body = <DownloadsScreen />
  else body = <TodayScreen />

  const activeTab = page === 'setup' ? '' : page

  return (
    <div className="fa-theme min-h-dvh">
      <div className="mx-auto w-full max-w-md px-4 pb-8">
        <header className="flex items-center justify-between gap-2 pt-5">
          <button
            type="button"
            onClick={() => navigate('workouts')}
            className="fa-tap -ms-2 inline-flex items-center gap-1 rounded-full px-2 text-sm font-bold text-muted"
            aria-label="חזרה לאימונים"
          >
            <span aria-hidden="true" className="rtl:rotate-180">←</span>
            אימונים
          </button>
          <p className="text-lg font-extrabold tracking-tight">
            <bdi>Fight Academy</bdi> <span className="fa-gold">·</span> אקדמיית לחימה
          </p>
        </header>
        <nav aria-label="אקדמיית לחימה" className="no-scrollbar -mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1">
          {TABS.map((tab) => {
            const active = tab.path === activeTab
            return (
              <button
                key={tab.path}
                type="button"
                onClick={() => go(tab.path)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-12 shrink-0 rounded-full px-4 text-sm font-bold transition ${
                  active ? 'bg-accent text-accent-ink' : 'border border-line bg-surface text-ink'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </nav>
        <div className="mt-3">{body}</div>
      </div>
    </div>
  )
}
