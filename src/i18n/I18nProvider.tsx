import { createContext, useContext, useMemo, type ReactNode } from 'react'
import type { Language } from '../db/types'
import { en } from './en'
import { he, type Dictionary } from './he'

const dictionaries: Record<Language, Dictionary> = { he, en }

export interface I18nValue {
  language: Language
  dir: 'rtl' | 'ltr'
  locale: string
  t: Dictionary
  formatNumber: (value: number) => string
}

const I18nContext = createContext<I18nValue | null>(null)

export function I18nProvider({ language, children }: { language: Language; children: ReactNode }) {
  const value = useMemo<I18nValue>(() => {
    const locale = language === 'he' ? 'he-IL' : 'en-US'
    return {
      language,
      dir: language === 'he' ? 'rtl' : 'ltr',
      locale,
      t: dictionaries[language],
      formatNumber: (number: number) =>
        new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(number),
    }
  }, [language])

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nValue {
  const context = useContext(I18nContext)
  if (!context) throw new Error('useI18n must be used within I18nProvider')
  return context
}
