import { useEffect, useState } from 'react'
import { detectHebrewVoice } from '../audio'
import { currentBuild, loadOffline, saveOffline, type OfflineRecord } from '../store'
import { BigButton, Card, Iso } from './shared'

interface PackCheck {
  swActive: boolean
  files: number
  bytes: number
  has3d: boolean
  hasApp: boolean
  missing: string[]
}

const fmtMb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1)} MB`

/** Inspects the service-worker precache that holds the app shell, lessons, motion data and rig code. */
async function checkPack(): Promise<PackCheck> {
  const result: PackCheck = { swActive: false, files: 0, bytes: 0, has3d: false, hasApp: false, missing: [] }
  if (!('serviceWorker' in navigator) || !('caches' in window)) return result
  result.swActive = !!navigator.serviceWorker.controller
  const base = new URL(import.meta.env.BASE_URL, location.href)
  const cachedPaths = new Set<string>()
  for (const name of await caches.keys()) {
    if (!name.includes('precache')) continue
    const cache = await caches.open(name)
    for (const request of await cache.keys()) {
      const response = await cache.match(request)
      if (!response) {
        result.missing.push(request.url)
        continue
      }
      cachedPaths.add(new URL(request.url).pathname)
      const size = (await response.clone().blob()).size
      result.files += 1
      result.bytes += size
      if (/\/viewer-[^/]+\.js/.test(request.url)) result.has3d = true
      if (/index\.html/.test(request.url)) result.hasApp = true
    }
  }
  // Compare with the build's precache list so a file that never arrived counts as missing.
  try {
    const sw = await (await fetch(new URL('sw.js', base), { cache: 'no-store' })).text()
    for (const [, url] of sw.matchAll(/url:"([^"]+)"/g)) {
      const path = new URL(url!, base).pathname
      if (!cachedPaths.has(path)) result.missing.push(path)
    }
  } catch {
    // offline: the list was compared on an earlier online check
  }
  return result
}

export function DownloadsScreen() {
  const [pack, setPack] = useState<PackCheck | null>(null)
  const [busy, setBusy] = useState(false)
  const [offline, setOffline] = useState<OfflineRecord | null>(null)
  const [voice, setVoice] = useState<'checking' | 'yes' | 'no'>('checking')
  const [storage, setStorage] = useState<{ usage: number; quota: number; persisted: boolean } | null>(null)

  const refresh = async () => {
    setBusy(true)
    try {
      const p = await checkPack()
      setPack(p)
      if (p.swActive && p.hasApp && p.has3d && p.missing.length === 0) {
        setOffline(await saveOffline({ verified: { build: currentBuild(), at: new Date().toISOString(), files: p.files, bytes: p.bytes } }))
      } else setOffline(await loadOffline())
      if (navigator.storage?.estimate) {
        const e = await navigator.storage.estimate()
        const persisted = (await navigator.storage.persisted?.()) ?? false
        setStorage({ usage: e.usage ?? 0, quota: e.quota ?? 0, persisted })
      }
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void refresh()
    void detectHebrewVoice().then((v) => setVoice(v ? 'yes' : 'no'))
  }, [])

  const repair = async () => {
    setBusy(true)
    try {
      const reg = await navigator.serviceWorker?.getRegistration()
      await reg?.update()
    } catch {
      // offline or unsupported: nothing to repair now
    }
    await refresh()
  }

  const persist = async () => {
    await navigator.storage?.persist?.()
    await refresh()
  }

  const build = currentBuild()
  const cached = !!pack && pack.swActive && pack.hasApp && pack.has3d && pack.missing.length === 0
  const coldOffline = offline?.lastOfflineLaunch?.build === build
  const ready = cached && coldOffline

  return (
    <div className="space-y-3">
      <Card className={ready ? 'border-[var(--fa-gold)]' : ''}>
        <p className="text-sm font-bold text-muted">חבילת אימון לא מקוונת</p>
        <p className={`mt-1 text-xl font-extrabold ${ready ? 'fa-gold' : ''}`}>
          {ready ? 'מוכן לשימוש ללא אינטרנט' : cached ? 'הקבצים נשמרו — נותרה בדיקת מצב טיסה' : 'עדיין לא מוכן ללא אינטרנט'}
        </p>
        <p className="mt-2 text-sm leading-relaxed text-muted">
          החבילה כוללת את מעטפת האפליקציה, השיעורים, נתוני התנועה, מודל התלת־ממד והצלילים (צלילים נוצרים במכשיר, בלי קבצים).
          ההיסטוריה שלך נשמרת בנפרד ולא נמחקת עם החבילה.
        </p>
        {pack ? (
          <ul className="mt-3 space-y-1 text-sm">
            <li>Service Worker פעיל: {pack.swActive ? 'כן' : 'לא (פתיחה דרך HTTPS או localhost נדרשת)'}</li>
            <li>
              קבצים: <Iso>{pack.files}</Iso> · גודל: <Iso>{fmtMb(pack.bytes)}</Iso>
            </li>
            <li>מודל תלת־ממד בחבילה: {pack.has3d ? 'כן' : 'לא'}</li>
            {pack.missing.length ? <li className="text-danger">חסרים {pack.missing.length} קבצים — לחץ "תיקון".</li> : null}
            <li>
              פתיחה קרה ללא רשת בגרסה הזו: {coldOffline ? `אומתה (${offline?.lastOfflineLaunch?.at.slice(0, 16).replace('T', ' ')})` : 'עדיין לא נבדקה'}
            </li>
          </ul>
        ) : (
          <p className="mt-2 text-sm text-muted">בודק…</p>
        )}
        {cached && !coldOffline ? (
          <ol className="mt-3 list-decimal space-y-1 ps-5 text-sm leading-relaxed">
            <li>הפעל מצב טיסה.</li>
            <li>סגור את האפליקציה לגמרי (החלקה למעלה ממתג האפליקציות).</li>
            <li>פתח אותה שוב ממסך הבית. האפליקציה תרשום את הפתיחה ללא רשת.</li>
            <li>חזור למסך הזה ובדוק שוב.</li>
          </ol>
        ) : null}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <BigButton variant="ghost" onClick={() => void refresh()} disabled={busy}>
            בדיקה
          </BigButton>
          <BigButton variant="ghost" onClick={() => void repair()} disabled={busy}>
            תיקון / עדכון
          </BigButton>
        </div>
      </Card>

      <Card>
        <p className="text-sm font-bold">קול עברי (נבדק בנפרד)</p>
        <p className="mt-1 text-sm text-muted">
          {voice === 'checking'
            ? 'בודק…'
            : voice === 'yes'
              ? 'נמצא קול עברי במכשיר. זמינותו ללא רשת תלויה במערכת ההפעלה ולא מובטחת.'
              : 'לא נמצא קול עברי. האימונים יעבדו עם כתוביות ופעמונים. החבילה לא כוללת קבצי דיבור.'}
        </p>
      </Card>

      <Card>
        <p className="text-sm font-bold">אחסון</p>
        {storage ? (
          <p className="mt-1 text-sm text-muted">
            בשימוש <Iso>{fmtMb(storage.usage)}</Iso> מתוך <Iso>{fmtMb(storage.quota)}</Iso> · אחסון קבוע: {storage.persisted ? 'כן' : 'לא'}
          </p>
        ) : (
          <p className="mt-1 text-sm text-muted">הדפדפן לא מדווח על נפח.</p>
        )}
        {storage && !storage.persisted ? (
          <div className="mt-3">
            <BigButton variant="soft" onClick={() => void persist()}>
              בקשת אחסון קבוע
            </BigButton>
          </div>
        ) : null}
        <p className="mt-2 text-xs leading-relaxed text-muted">
          אין צורך למחוק נתוני אתר כדי לתקן — זה מוחק גם את ההיסטוריה. לגיבוי: הגדרות → גיבוי.
        </p>
      </Card>
    </div>
  )
}
