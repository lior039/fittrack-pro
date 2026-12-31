export const ROUTES = ['home', 'workouts', 'nutrition', 'progress', 'settings'] as const

export type Route = (typeof ROUTES)[number]

export function isRoute(value: string): value is Route {
  return (ROUTES as readonly string[]).includes(value)
}

export interface AppLocation {
  tab: Route
  /** Path segments after the tab, e.g. ['library', 'bb-bench-press']. */
  segments: string[]
}

const VALID_SUB: Record<Route, string[]> = {
  home: [],
  workouts: ['active', 'library', 'plans', 'history', 'boxing', 'planner', 'fight'],
  nutrition: ['add', 'scan', 'recipes'],
  progress: ['weight', 'steps', 'activity', 'records', 'recovery'],
  settings: [],
}

export function parseLocation(hash: string): AppLocation {
  const clean = hash.replace(/^#\/?/, '').split('?')[0] ?? ''
  const parts = clean.split('/').filter(Boolean)
  const tab = parts[0] && isRoute(parts[0]) ? parts[0] : 'home'
  const rest = parts.slice(1)
  const allowed = VALID_SUB[tab]
  // Unknown segments fall back to the tab root so a stale link never blanks the app.
  if (rest.length > 0 && !allowed.includes(rest[0] ?? '')) return { tab, segments: [] }
  return { tab, segments: rest }
}

export function readLocation(): AppLocation {
  return parseLocation(window.location.hash)
}

export function readRoute(): Route {
  return readLocation().tab
}

export function navigate(path: string): void {
  const next = `#/${path.replace(/^#?\/?/, '')}`
  if (window.location.hash === next) {
    window.scrollTo({ top: 0, behavior: 'smooth' })
    return
  }
  window.location.hash = next
}

export function navigateTab(route: Route): void {
  navigate(route)
}

export function goBack(fallback: Route): void {
  if (window.history.length > 1) window.history.back()
  else navigate(fallback)
}

export function channelFor(tab: Route, segments: string[]): string {
  return [tab, ...segments].join('/')
}
