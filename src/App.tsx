import { useEffect, useState, type ComponentType } from 'react'
import { I18nProvider } from './i18n/I18nProvider'
import { useSettings } from './state/SettingsProvider'
import { BottomNav } from './components/BottomNav'
import { OfflineBanner } from './components/OfflineBanner'
import { DashboardScreen } from './screens/DashboardScreen'
import { WorkoutsScreen } from './screens/WorkoutsScreen'
import { NutritionScreen } from './screens/NutritionScreen'
import { ProgressScreen } from './screens/ProgressScreen'
import { SettingsScreen } from './screens/SettingsScreen'
import { ActiveWorkoutScreen } from './screens/workouts/ActiveWorkoutScreen'
import { LibraryScreen } from './screens/workouts/LibraryScreen'
import { PlansScreen } from './screens/workouts/PlansScreen'
import { HistoryScreen } from './screens/workouts/HistoryScreen'
import { BoxingScreen } from './screens/BoxingScreen'
import { PlannerScreen } from './screens/workouts/PlannerScreen'
import { RecoveryScreen } from './screens/progress/RecoveryScreen'
import { AddFoodScreen } from './screens/nutrition/AddFoodScreen'
import { ScannerScreen } from './screens/nutrition/ScannerScreen'
import { RecipesScreen } from './screens/nutrition/RecipesScreen'
import { readLocation } from './navigation'
import { FightAcademy } from './fight/ui/FightAcademy'

interface View {
  Screen: ComponentType
  hideNav: boolean
}

function resolve(location: ReturnType<typeof readLocation>): View {
  const [sub] = location.segments
  if (location.tab === 'workouts') {
    if (sub === 'active') return { Screen: ActiveWorkoutScreen, hideNav: true }
    if (sub === 'library') return { Screen: LibraryScreen, hideNav: false }
    if (sub === 'plans') return { Screen: PlansScreen, hideNav: false }
    if (sub === 'history') return { Screen: HistoryScreen, hideNav: false }
    if (sub === 'boxing') return { Screen: BoxingScreen, hideNav: false }
    if (sub === 'planner') return { Screen: PlannerScreen, hideNav: false }
    if (sub === 'fight') return { Screen: FightAcademy, hideNav: location.segments[1] === 'session' }
    return { Screen: WorkoutsScreen, hideNav: false }
  }
  if (location.tab === 'nutrition') {
    if (sub === 'add') return { Screen: AddFoodScreen, hideNav: false }
    if (sub === 'scan') return { Screen: ScannerScreen, hideNav: false }
    if (sub === 'recipes') return { Screen: RecipesScreen, hideNav: false }
    return { Screen: NutritionScreen, hideNav: false }
  }
  if (location.tab === 'progress') {
    if (sub === 'recovery') return { Screen: RecoveryScreen, hideNav: false }
    return { Screen: ProgressScreen, hideNav: false }
  }
  if (location.tab === 'settings') return { Screen: SettingsScreen, hideNav: false }
  return { Screen: DashboardScreen, hideNav: false }
}

export default function App() {
  const { settings } = useSettings()
  const [location, setLocation] = useState(readLocation)

  useEffect(() => {
    const onHashChange = () => setLocation(readLocation())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [location])

  const { Screen, hideNav } = resolve(location)
  const key = [location.tab, ...location.segments].join('/')

  return (
    <I18nProvider language={settings.language}>
      <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col">
        {/* Opaque cover for the translucent iOS status bar so scrolled content
            never shows behind the clock. */}
        <div aria-hidden="true" className="safe-top-scrim fixed inset-x-0 top-0 z-30 bg-bg" />
        <OfflineBanner />
        <main className={hideNav ? 'flex-1 pt-safe' : 'flex-1 pb-28 pt-safe'}>
          <div key={key} className="anim-rise">
            <Screen />
          </div>
        </main>
        {hideNav ? null : <BottomNav active={location.tab} />}
      </div>
    </I18nProvider>
  )
}
