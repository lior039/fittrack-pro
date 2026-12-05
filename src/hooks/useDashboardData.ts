import { useEffect, useState } from 'react'
import { getDashboardSummary, type DashboardSummary } from '../db/summary'
import { useSettings } from '../state/SettingsProvider'

type State =
  | { status: 'loading'; summary: DashboardSummary | null }
  | { status: 'ready'; summary: DashboardSummary }
  | { status: 'error'; summary: DashboardSummary | null }

export function useDashboardData() {
  const { settings } = useSettings()
  const [state, setState] = useState<State>({ status: 'loading', summary: null })
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    let cancelled = false

    const load = async () => {
      try {
        const summary = await getDashboardSummary()
        if (!cancelled) setState({ status: 'ready', summary })
      } catch {
        if (!cancelled) setState((previous) => ({ status: 'error', summary: previous.summary }))
      }
    }

    void load()

    const onVisible = () => {
      if (document.visibilityState === 'visible') void load()
    }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('focus', onVisible)
    window.addEventListener('online', onVisible)

    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('focus', onVisible)
      window.removeEventListener('online', onVisible)
    }
  }, [settings.updatedAt, nonce])

  return { ...state, reload: () => setNonce((value) => value + 1) }
}
