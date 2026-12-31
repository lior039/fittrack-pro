import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { navigate } from '../../navigation'
import { createDefaultProfile, type FightProfile } from '../safety'
import { loadProfile, saveProfile } from '../store'

export function useFightProfile(): {
  profile: FightProfile
  loaded: boolean
  error: boolean
  save: (next: FightProfile) => Promise<void>
} {
  const [profile, setProfile] = useState<FightProfile>(() => createDefaultProfile())
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState(false)
  useEffect(() => {
    let cancelled = false
    loadProfile()
      .then((p) => {
        if (!cancelled) {
          setProfile(p)
          setLoaded(true)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError(true)
          setLoaded(true)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])
  const save = useCallback(async (next: FightProfile) => {
    setProfile(await saveProfile(next))
  }, [])
  return { profile, loaded, error, save }
}

export function go(path: string): void {
  navigate(`workouts/fight${path ? `/${path}` : ''}`)
}

export function fmtClock(totalSec: number): string {
  const s = Math.max(0, Math.ceil(totalSec))
  const m = Math.floor(s / 60)
  return `${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export function fmtMinutes(sec: number): string {
  const m = Math.round(sec / 60)
  return `${m} דק׳`
}

/** Bidirectional isolation for Latin labels and numbers inside Hebrew text. */
export function Iso({ children }: { children: ReactNode }) {
  return <bdi dir="auto">{children}</bdi>
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`card p-4 ${className}`}>{children}</section>
}

export function BigButton({
  children,
  onClick,
  disabled,
  variant = 'primary',
  label,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  variant?: 'primary' | 'ghost' | 'danger' | 'soft'
  label?: string
}) {
  const styles = {
    primary: 'bg-accent text-accent-ink',
    soft: 'bg-accent-soft text-accent border border-accent/30',
    ghost: 'border border-line text-ink bg-surface',
    danger: 'border border-danger/50 text-danger bg-surface',
  }[variant]
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`fa-tap inline-flex w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-base font-extrabold transition active:scale-[0.98] disabled:opacity-40 ${styles}`}
    >
      {children}
    </button>
  )
}

export function Chip({
  active,
  onClick,
  children,
  label,
}: {
  active: boolean
  onClick: () => void
  children: ReactNode
  label?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label={label}
      className={`min-h-12 rounded-full border px-4 text-sm font-bold transition ${
        active ? 'border-accent bg-accent text-accent-ink' : 'border-line bg-surface text-ink'
      }`}
    >
      {children}
    </button>
  )
}

export function ReviewBadge({ status }: { status: 'draft' | 'source-checked' | 'pro-reviewed' }) {
  const text = { draft: 'טיוטה — טרם נסקר', 'source-checked': 'נבדק מול מקור', 'pro-reviewed': 'נסקר על ידי מאמן' }[status]
  return (
    <span className="inline-flex items-center rounded-full border border-line px-2.5 py-1 text-[11px] font-bold text-muted">
      {text}
    </span>
  )
}

export const SOLO_NOTE =
  'תרגול לבד מאפשר לחזור על תגובות, אבל לא מוכיח הגנה מול יריב אמיתי. מומלץ שמאמן מוסמך יבדוק תנועות לא מוכרות, במיוחד בעיטות ותנועות ראש.'
