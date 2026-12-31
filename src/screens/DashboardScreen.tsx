import type { ReactNode } from 'react'
import { useAsyncData } from '../hooks/useAsyncData'
import { getActiveWorkout } from '../db/workouts'
import { useI18n } from '../i18n/I18nProvider'
import { useSettings } from '../state/SettingsProvider'
import { useDashboardData } from '../hooks/useDashboardData'
import { useInstallPrompt } from '../hooks/useInstallPrompt'
import { useCoachData } from '../hooks/useCoachData'
import { navigate } from '../navigation'
import { ProgressRing } from '../components/ProgressRing'
import { clamp, formatLongDate, startOfWeek, timeOfDay } from '../lib/format'
import { buildCoachTips, type CoachTip } from '../lib/coach'
import {
  ArrowIcon,
  BowlIcon,
  CalendarIcon,
  CloseIcon,
  DownloadIcon,
  DumbbellIcon,
  FlameIcon,
  FootstepsIcon,
  MoonIcon,
  PlayIcon,
  ScaleIcon,
  ShieldIcon,
  SparkIcon,
  TimerIcon,
} from '../components/icons'

function weekdayLetters(locale: string, weekStart: Date): string[] {
  const formatter = new Intl.DateTimeFormat(locale, { weekday: 'narrow' })
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(weekStart)
    date.setDate(date.getDate() + index)
    return formatter.format(date)
  })
}

const DEFAULT_ORDER = ['hero', 'coach', 'stats', 'week', 'plan', 'quick']

export function DashboardScreen() {
  const { t, locale, formatNumber } = useI18n()
  const { settings, updateSettings } = useSettings()
  const { status, summary, reload } = useDashboardData()
  const { canInstall, isStandalone, isIOS, install } = useInstallPrompt()
  const { data: active } = useAsyncData(() => getActiveWorkout(), null)
  const coachData = useCoachData()

  const today = new Date()
  const weekStart = startOfWeek(today)
  const weekLetters = weekdayLetters(locale, weekStart)
  const todayIndex = today.getDay()

  const goal = settings.goals.calories
  const calories = summary?.caloriesToday ?? null
  const ratio = clamp(goal > 0 && calories !== null ? calories / goal : 0, 0, 1)
  const display = (value: number | null) => (value === null ? '—' : formatNumber(value))

  const hasContent =
    summary !== null &&
    (summary.workoutsThisWeek > 0 ||
      summary.caloriesToday > 0 ||
      summary.stepsToday > 0 ||
      summary.latestWeight !== null)
  const showInstall = !isStandalone && !settings.installPromptDismissed && (canInstall || isIOS)

  const tips = buildCoachTips({
    workoutsThisWeek: summary?.workoutsThisWeek ?? 0,
    daysSinceLastWorkout: coachData.daysSinceLastWorkout,
    caloriesToday: summary?.caloriesToday ?? null,
    calorieGoal: settings.goals.calories,
    proteinAvg7: coachData.proteinAvg7,
    proteinGoal: settings.goals.protein,
    sleepAvg7: coachData.sleepAvg7,
    sorenessAvg7: coachData.sorenessAvg7,
    weightChange7: coachData.weightChange7,
    weightKg: coachData.weightKg,
    stepsToday: summary?.stepsToday ?? null,
    stepGoal: settings.goals.steps,
    plannedToday: coachData.plannedToday,
    goalType: settings.goals.type,
  })

  const order =
    settings.dashboard.order.length > 0
      ? [...new Set(settings.dashboard.order)]
      : DEFAULT_ORDER
  const visible = order.filter(
    (key) => DEFAULT_ORDER.includes(key) && !settings.dashboard.hidden.includes(key),
  )

  const sections: Record<string, ReactNode> = {
    hero: (
      <section className="card relative mt-5 overflow-hidden p-5">
        <div className="pointer-events-none absolute -top-20 end-[-3.5rem] size-44 rounded-full bg-accent-soft blur-3xl" />
        <div className="relative flex items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-muted">
              {t.dashboard.calories}
            </p>
            <div className="mt-2 flex flex-wrap items-baseline gap-x-1.5">
              <span className="text-[38px] font-extrabold leading-none tracking-tight tabular-nums">
                {display(calories)}
              </span>
              <span className="text-sm font-semibold text-muted">
                / {formatNumber(goal)} {t.common.kcal}
              </span>
            </div>
            <div className="mt-4 h-1.5 w-full overflow-hidden rounded-full bg-line">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-700"
                style={{ width: `${ratio * 100}%`, boxShadow: '0 0 14px var(--app-glow)' }}
              />
            </div>
            <p className="mt-2.5 text-[10px] leading-snug text-muted">{t.dashboard.dataNote}</p>
          </div>
          <ProgressRing value={ratio} size={92} stroke={8}>
            <div className="text-center">
              <p className="text-[15px] font-extrabold tabular-nums">{Math.round(ratio * 100)}%</p>
              <p className="text-[9px] font-semibold text-muted">{t.nav.nutrition}</p>
            </div>
          </ProgressRing>
        </div>
      </section>
    ),
    coach: (
      <CoachCard
        tips={tips}
        onPlanner={() => navigate('workouts/planner')}
        onRecovery={() => navigate('progress/recovery')}
      />
    ),
    stats: (
      <div className="mt-2.5 grid grid-cols-3 gap-2.5">
        <StatTile
          value={display(summary?.workoutsThisWeek ?? null)}
          label={t.dashboard.workoutsWeek}
          icon={<DumbbellIcon className="size-4" />}
        />
        <StatTile
          value={display(summary?.stepsToday ?? null)}
          label={t.dashboard.steps}
          icon={<FootstepsIcon className="size-4" />}
        />
        <StatTile
          value={display(summary?.streak ?? null)}
          label={t.dashboard.streak}
          icon={<FlameIcon className="size-4" />}
        />
      </div>
    ),
    week: (
      <section className="card mt-2.5 p-5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold">{t.dashboard.consistentTitle}</h2>
          <span className="text-[11px] font-semibold text-muted">
            {formatNumber(summary?.workoutsThisWeek ?? 0)} · {t.nav.workouts}
          </span>
        </div>
        <div className="mt-4 flex items-end justify-between gap-1">
          {weekLetters.map((letter, index) => {
            const isDone = summary?.workoutDaysThisWeek.includes(dayKeyOf(weekStart, index)) ?? false
            const isToday = index === todayIndex
            return (
              <div key={`${letter}-${index}`} className="flex flex-1 flex-col items-center gap-2">
                <span
                  className={`grid size-7 place-items-center rounded-full border transition-colors duration-300 ${
                    isDone
                      ? 'border-accent bg-accent text-accent-ink'
                      : 'border-line bg-elevated text-transparent'
                  } ${isToday && !isDone ? 'ring-1 ring-accent/50' : ''}`}
                >
                  <span className="size-1.5 rounded-full bg-current" />
                </span>
                <span className={`text-[10px] font-semibold ${isToday ? 'text-accent' : 'text-muted'}`}>
                  {letter}
                </span>
              </div>
            )
          })}
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted">{t.dashboard.consistentHint}</p>
      </section>
    ),
    plan: coachData.plannedToday ? (
      <button
        type="button"
        onClick={() => navigate('workouts/planner')}
        className="card mt-2.5 flex w-full items-center gap-3 border-accent/40 p-4 text-start"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-ink">
          <CalendarIcon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-accent">
            {t.features.planner.today}
          </span>
          <span className="block truncate text-xs font-bold">{coachData.plannedToday}</span>
        </span>
        <ArrowIcon className="size-4 shrink-0 text-accent rtl:rotate-180" />
      </button>
    ) : null,
    quick: (
      <>
      <button
        type="button"
        onClick={() => navigate('workouts/fight')}
        className="card mt-2.5 flex w-full items-center gap-3 border-accent/40 p-4 text-start"
      >
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-ink">
          <TimerIcon className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-bold uppercase tracking-wide text-accent">{t.features.fight.today}</span>
          <span className="block text-xs font-bold">{t.features.fight.subtitle}</span>
        </span>
        <ArrowIcon className="size-4 shrink-0 text-accent rtl:rotate-180" />
      </button>
      <section className="mt-5">
        <h2 className="px-1 text-sm font-bold">{t.dashboard.quickActions}</h2>
        <div className="mt-3 grid grid-cols-2 gap-2.5">
          {[
            { label: t.dashboard.startWorkout, icon: PlayIcon, route: 'workouts/active', accent: true },
            { label: t.dashboard.logWeight, icon: ScaleIcon, route: 'progress', accent: false },
            { label: t.dashboard.boxing, icon: TimerIcon, route: 'workouts/boxing', accent: false },
            { label: t.dashboard.scanFood, icon: BowlIcon, route: 'nutrition/scan', accent: false },
          ].map((action) => {
            const Icon = action.icon
            return (
              <button
                key={action.label}
                type="button"
                onClick={() => navigate(action.route)}
                className={`group flex items-center gap-3 rounded-2xl border p-3.5 text-start transition active:scale-[0.98] ${
                  action.accent
                    ? 'border-accent/40 bg-accent-soft text-ink'
                    : 'border-line bg-surface text-ink'
                }`}
              >
                <span
                  className={`grid size-9 shrink-0 place-items-center rounded-xl ${
                    action.accent ? 'bg-accent text-accent-ink' : 'bg-elevated text-accent'
                  }`}
                >
                  <Icon className="size-4" />
                </span>
                <span className="text-xs font-bold leading-tight">{action.label}</span>
              </button>
            )
          })}
        </div>
      </section>
      </>
    ),
  }

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-4">
      <header className="flex items-start justify-between gap-3 pt-7">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-muted">
            {t.greeting[timeOfDay(today)]} · {formatLongDate(today, locale)}
          </p>
          <h1 className="mt-1 text-[27px] font-extrabold leading-tight tracking-tight">
            {t.dashboard.title}
          </h1>
        </div>
        <div
          className="grid size-11 shrink-0 place-items-center rounded-2xl border border-line bg-surface shadow-lg"
          aria-hidden="true"
        >
          <DumbbellIcon className="size-5 text-accent" />
        </div>
      </header>

      {active ? (
        <button
          type="button"
          onClick={() => navigate('workouts/active')}
          className="card mt-4 flex w-full items-center gap-3 border-accent/40 p-3.5 text-start"
        >
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent text-accent-ink">
            <PlayIcon className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[10px] font-bold uppercase tracking-wide text-accent">
              {t.dashboard.resumeTitle}
            </span>
            <span className="block truncate text-xs text-muted">{active.workout.name}</span>
          </span>
          <ArrowIcon className="size-4 shrink-0 text-accent rtl:rotate-180" />
        </button>
      ) : null}

      {status === 'error' ? (
        <div className="card mt-2.5 flex items-center justify-between gap-3 border-danger/40 p-4">
          <p className="text-xs font-semibold text-danger">{t.dashboard.loadError}</p>
          <button
            type="button"
            onClick={reload}
            className="rounded-full border border-line px-3 py-1.5 text-[11px] font-bold text-ink"
          >
            {t.common.retry}
          </button>
        </div>
      ) : null}

      {visible.map((key) => (
        <div key={key}>{sections[key] ?? null}</div>
      ))}

      {status === 'ready' && !hasContent ? (
        <section className="card mt-2.5 border-dashed p-5">
          <div className="flex items-center gap-2 text-accent">
            <ShieldIcon className="size-4" />
            <p className="text-xs font-bold">{t.dashboard.emptyTitle}</p>
          </div>
          <p className="mt-2 text-sm leading-relaxed text-muted">{t.dashboard.emptyBody}</p>
          <button
            type="button"
            onClick={() => navigate('workouts')}
            className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-xs font-extrabold text-accent-ink transition active:scale-95"
          >
            {t.dashboard.startNow}
            <ArrowIcon className="size-3.5 rtl:rotate-180" />
          </button>
        </section>
      ) : null}

      {showInstall ? (
        <section className="card mt-2.5 flex items-center gap-3 p-4">
          <div className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent">
            <DownloadIcon className="size-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold">{t.dashboard.installTitle}</p>
            <p className="mt-0.5 text-[11px] leading-snug text-muted">
              {canInstall ? t.dashboard.installBody : t.settings.iosInstall}
            </p>
          </div>
          {canInstall ? (
            <button
              type="button"
              onClick={() => void install()}
              className="rounded-full bg-accent px-3 py-1.5 text-[11px] font-extrabold text-accent-ink"
            >
              {t.dashboard.installCta}
            </button>
          ) : null}
          <button
            type="button"
            aria-label={t.common.dismiss}
            onClick={() => void updateSettings({ installPromptDismissed: true })}
            className="grid size-7 place-items-center rounded-full text-muted transition hover:text-ink"
          >
            <CloseIcon className="size-4" />
          </button>
        </section>
      ) : null}

      <p className="mt-6 text-center text-[10px] font-medium text-muted/70">
        {t.app.name} · {t.app.tagline}
      </p>
    </div>
  )
}

function CoachCard({
  tips,
  onPlanner,
  onRecovery,
}: {
  tips: CoachTip[]
  onPlanner: () => void
  onRecovery: () => void
}) {
  const { t } = useI18n()
  const primary = tips[0]
  return (
    <section className="card mt-2.5 overflow-hidden p-4">
      <div className="flex items-center gap-2">
        <span className="grid size-7 place-items-center rounded-lg bg-accent-soft text-accent">
          <SparkIcon className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold leading-tight">{t.features.coach.title}</h2>
          <p className="text-[10px] leading-tight text-muted">{t.features.coach.subtitle}</p>
        </div>
      </div>

      {primary ? (
        <div className="mt-3 space-y-1.5">
          {tips.map((tip) => (
            <p
              key={tip.code}
              className={`flex items-start gap-2 text-[11px] leading-relaxed ${
                tip.tone === 'attention' ? 'text-ink' : 'text-muted'
              }`}
            >
              <span
                aria-hidden="true"
                className={`mt-1 size-1.5 shrink-0 rounded-full ${
                  tip.tone === 'attention' ? 'bg-accent' : 'bg-muted/60'
                }`}
              />
              <span>
                {t.features.coach[tip.code].replace(/\{(\w+)\}/g, (_match, key: string) =>
                  tip.values[key] ?? '',
                )}
              </span>
            </p>
          ))}
          <div className="flex flex-wrap gap-1.5 pt-1">
            <button
              type="button"
              onClick={onPlanner}
              className="chip"
            >
              <CalendarIcon className="size-3" />
              {t.features.coach.openPlanner}
            </button>
            <button type="button" onClick={onRecovery} className="chip">
              <MoonIcon className="size-3" />
              {t.features.coach.openRecovery}
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-3 text-[11px] leading-relaxed text-muted">
          <span className="font-bold text-ink">{t.features.coach.empty}. </span>
          {t.features.coach.emptyBody}
        </p>
      )}
    </section>
  )
}

function dayKeyOf(weekStart: Date, offset: number): string {
  const date = new Date(weekStart)
  date.setDate(date.getDate() + offset)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function StatTile({
  value,
  label,
  icon,
}: {
  value: string
  label: string
  icon: ReactNode
}) {
  return (
    <div className="card flex flex-col gap-2 p-3.5">
      <span className="grid size-7 place-items-center rounded-lg bg-elevated text-accent">
        {icon}
      </span>
      <p className="text-lg font-extrabold leading-none tabular-nums">{value}</p>
      <p className="text-[10px] font-semibold leading-tight text-muted">{label}</p>
    </div>
  )
}
