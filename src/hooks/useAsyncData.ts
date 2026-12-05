import { useCallback, useEffect, useState } from 'react'

interface AsyncState<T> {
  data: T
  loading: boolean
  error: boolean
}

/**
 * Loads async data and reloads when the version changes or the tab regains
 * focus. Initial value is used until the first load resolves, so lists render
 * empty instead of undefined.
 */
export function useAsyncData<T>(loader: () => Promise<T>, initial: T): AsyncState<T> & { reload: () => void } {
  const [state, setState] = useState<AsyncState<T>>({ data: initial, loading: true, error: false })
  const [version, setVersion] = useState(0)

  const reload = useCallback(() => setVersion((value) => value + 1), [])

  useEffect(() => {
    let cancelled = false
    setState((previous) => ({ ...previous, loading: true }))
    loader()
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: false })
      })
      .catch(() => {
        if (!cancelled) setState((previous) => ({ ...previous, loading: false, error: true }))
      })
    return () => {
      cancelled = true
    }
    // The loader is intentionally not a dependency: screens pass inline closures.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [reload])

  return { ...state, reload }
}
