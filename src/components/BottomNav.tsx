import { useI18n } from '../i18n/I18nProvider'
import { navigateTab, type Route } from '../navigation'
import { BowlIcon, ChartIcon, DumbbellIcon, HomeIcon, SettingsIcon } from './icons'

const items: { route: Route; icon: typeof HomeIcon }[] = [
  { route: 'home', icon: HomeIcon },
  { route: 'workouts', icon: DumbbellIcon },
  { route: 'nutrition', icon: BowlIcon },
  { route: 'progress', icon: ChartIcon },
  { route: 'settings', icon: SettingsIcon },
]

export function BottomNav({ active }: { active: Route }) {
  const { t } = useI18n()

  const labels: Record<Route, string> = {
    home: t.nav.home,
    workouts: t.nav.workouts,
    nutrition: t.nav.nutrition,
    progress: t.nav.progress,
    settings: t.nav.settings,
  }

  return (
    <nav
      aria-label={t.app.name}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/85 backdrop-blur-xl"
    >
      <div className="pb-safe mx-auto flex w-full max-w-md items-stretch px-2 pt-1.5">
        {items.map((item) => {
          const Icon = item.icon
          const isActive = item.route === active
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => navigateTab(item.route)}
              aria-current={isActive ? 'page' : undefined}
              className="group relative flex flex-1 flex-col items-center gap-1 rounded-2xl px-1 pb-2 pt-2.5 transition-colors"
            >
              {isActive && (
                <span className="absolute -top-[7px] h-[3px] w-7 rounded-full bg-accent shadow-[0_0_12px_var(--app-accent)]" />
              )}
              <span
                className={`grid size-7 place-items-center transition-all duration-200 ${
                  isActive
                    ? 'text-accent'
                    : 'text-muted group-hover:text-ink group-active:scale-90'
                }`}
              >
                <Icon className="size-[22px]" />
              </span>
              <span
                className={`text-[10.5px] font-semibold leading-none transition-colors ${
                  isActive ? 'text-ink' : 'text-muted'
                }`}
              >
                {labels[item.route]}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
