import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { createDefaultSettings } from '../db/defaults'
import { getSettings, updateSettings as persistSettings, type SettingsPatch } from '../db'
import type { AppSettings, Language, ThemeMode } from '../db/types'

const PREFERENCES_KEY = 'fittrack.preferences'

interface CachedPreferences {
  language: Language
  theme: ThemeMode
}

function readCachedPreferences(): CachedPreferences {
  try {
    const raw = localStorage.getItem(PREFERENCES_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<CachedPreferences>
      return {
        language: parsed.language === 'en' ? 'en' : 'he',
        theme: parsed.theme === 'light' ? 'light' : 'dark',
      }
    }
  } catch {
    // Corrupt cache should never block startup.
  }
  return { language: 'he', theme: 'dark' }
}

function writeCachedPreferences(settings: AppSettings): void {
  try {
    localStorage.setItem(
      PREFERENCES_KEY,
      JSON.stringify({ language: settings.language, theme: settings.theme }),
    )
  } catch {
    // Storage can be full or blocked; IndexedDB remains the source of truth.
  }
}

function applyAppearance(settings: AppSettings): void {
  const root = document.documentElement
  root.lang = settings.language
  root.dir = settings.language === 'he' ? 'rtl' : 'ltr'
  root.classList.remove('light', 'dark')
  root.classList.add(settings.theme)
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', settings.theme === 'dark' ? '#07080a' : '#f4f6f2')
}

interface SettingsValue {
  settings: AppSettings
  ready: boolean
  error: boolean
  updateSettings: (patch: SettingsPatch) => Promise<AppSettings>
  reload: () => Promise<void>
}

const SettingsContext = createContext<SettingsValue | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(() => {
    const cache = readCachedPreferences()
    return { ...createDefaultSettings(), ...cache }
  })
  const [ready, setReady] = useState(false)
  const [error, setError] = useState(false)

  const load = useCallback(async () => {
    try {
      const stored = await getSettings()
      setSettings(stored)
      setError(false)
    } catch {
      // Keep cached defaults so the app stays usable.
      setError(true)
    } finally {
      setReady(true)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  useEffect(() => {
    applyAppearance(settings)
    writeCachedPreferences(settings)
  }, [settings])

  const updateSettings = useCallback(async (patch: SettingsPatch) => {
    const next = await persistSettings(patch)
    setSettings(next)
    return next
  }, [])

  return (
    <SettingsContext.Provider
      value={{ settings, ready, error, updateSettings, reload: load }}
    >
      {children}
    </SettingsContext.Provider>
  )
}

export function useSettings(): SettingsValue {
  const context = useContext(SettingsContext)
  if (!context) throw new Error('useSettings must be used within SettingsProvider')
  return context
}
