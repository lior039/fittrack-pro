import { useEffect, useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'

export function OfflineBanner() {
  const { t } = useI18n()
  const [online, setOnline] = useState(() => navigator.onLine)

  useEffect(() => {
    const up = () => setOnline(true)
    const down = () => setOnline(false)
    window.addEventListener('online', up)
    window.addEventListener('offline', down)
    return () => {
      window.removeEventListener('online', up)
      window.removeEventListener('offline', down)
    }
  }, [])

  if (online) return null

  return (
    <div
      role="status"
      className="pt-safe anim-fade sticky top-0 z-30 border-b border-line bg-elevated/95 px-4 py-2 text-center text-[11px] font-semibold text-muted backdrop-blur"
    >
      {t.common.offline}
    </div>
  )
}
