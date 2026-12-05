import { useEffect, type ReactNode } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { CloseIcon } from './icons'

/* ------------------------------------------------------------------- sheet */

export function Sheet({
  open,
  title,
  onClose,
  children,
  footer,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = previous
    }
  }, [open, onClose])

  if (!open) return null

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center">
      <button
        type="button"
        aria-label="close"
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="anim-rise relative mx-auto flex max-h-[92dvh] w-full max-w-md flex-col rounded-t-3xl border border-line bg-surface shadow-2xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 className="text-base font-extrabold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="close"
            className="grid size-8 place-items-center rounded-full text-muted transition hover:text-ink"
          >
            <CloseIcon className="size-4" />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer ? <div className="border-t border-line px-5 py-3 pb-safe">{footer}</div> : null}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ inputs */

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  size = 'md',
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  label: string
  size?: 'sm' | 'md'
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="flex rounded-xl border border-line bg-bg/60 p-1"
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`flex-1 rounded-lg font-bold transition-all duration-200 ${
              size === 'sm' ? 'px-2 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
            } ${active ? 'bg-accent text-accent-ink shadow-sm' : 'text-muted hover:text-ink'}`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

const inputClass =
  'w-full rounded-xl border border-line bg-bg/60 px-3 py-2.5 text-sm font-semibold text-ink transition-colors focus:border-accent/60'

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  suffix,
  placeholder,
  id,
}: {
  label: string
  value: number | null
  onChange: (value: number | null) => void
  min?: number
  max?: number
  step?: number
  suffix?: string
  placeholder?: string
  id?: string
}) {
  const inputId = id ?? `field-${label.replace(/\s+/g, '-')}`
  return (
    <label htmlFor={inputId} className="block">
      <span className="text-[11px] font-bold uppercase tracking-wide text-muted">{label}</span>
      <span className="mt-1 flex items-center gap-2">
        <input
          id={inputId}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step={step}
          value={value === null ? '' : value}
          placeholder={placeholder}
          onChange={(event) => {
            const raw = event.target.value.trim()
            if (!raw) {
              onChange(null)
              return
            }
            const parsed = Number(raw.replace(',', '.'))
            onChange(Number.isFinite(parsed) ? parsed : null)
          }}
          className={`${inputClass} tabular-nums`}
        />
        {suffix ? <span className="shrink-0 text-[11px] font-semibold text-muted">{suffix}</span> : null}
      </span>
    </label>
  )
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  type = 'text',
  dir,
  list,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  placeholder?: string
  type?: 'text' | 'search' | 'password' | 'date' | 'tel'
  dir?: 'rtl' | 'ltr'
  list?: string
}) {
  return (
    <label className="block">
      <span className="text-[11px] font-bold uppercase tracking-wide text-muted">{label}</span>
      <input
        type={type}
        value={value}
        dir={dir}
        list={list}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} mt-1`}
      />
    </label>
  )
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
  hint?: string
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <p className="text-sm font-bold">{label}</p>
        {hint ? <p className="mt-1 text-[11px] leading-relaxed text-muted">{hint}</p> : null}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full border transition-colors ${
          checked ? 'border-accent bg-accent' : 'border-line bg-elevated'
        }`}
      >
        <span
          className={`absolute top-0.5 size-4.5 rounded-full transition-all ${
            checked ? 'start-[calc(100%-1.25rem)] bg-accent-ink' : 'start-0.5 bg-muted'
          }`}
          style={{ width: 18, height: 18 }}
        />
      </button>
    </div>
  )
}

/* ------------------------------------------------------------------- misc */

export function Button({
  children,
  onClick,
  variant = 'primary',
  disabled,
  full,
  type = 'button',
}: {
  children: ReactNode
  onClick?: () => void
  variant?: 'primary' | 'ghost' | 'danger' | 'soft'
  disabled?: boolean
  full?: boolean
  type?: 'button' | 'submit'
}) {
  const styles = {
    primary: 'bg-accent text-accent-ink',
    soft: 'bg-accent-soft text-accent border border-accent/30',
    ghost: 'border border-line text-ink',
    danger: 'border border-danger/40 text-danger',
  }[variant]
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-extrabold transition active:scale-[0.97] disabled:opacity-40 ${styles} ${
        full ? 'w-full' : ''
      }`}
    >
      {children}
    </button>
  )
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon?: ReactNode
  title: string
  body?: string
  action?: ReactNode
}) {
  return (
    <div className="card mt-3 border-dashed p-5 text-center">
      {icon ? (
        <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-accent-soft text-accent">
          {icon}
        </span>
      ) : null}
      <p className="mt-3 text-sm font-bold">{title}</p>
      {body ? <p className="mt-1.5 text-xs leading-relaxed text-muted">{body}</p> : null}
      {action ? <div className="mt-4 flex justify-center">{action}</div> : null}
    </div>
  )
}

export function ProgressBar({ ratio, danger }: { ratio: number; danger?: boolean }) {
  const clamped = Math.min(1, Math.max(0, ratio))
  return (
    <div className="h-1.5 w-full overflow-hidden rounded-full bg-line">
      <div
        className={`h-full rounded-full transition-[width] duration-500 ${danger ? 'bg-danger' : 'bg-accent'}`}
        style={{ width: `${clamped * 100}%`, boxShadow: danger ? undefined : '0 0 14px var(--app-glow)' }}
      />
    </div>
  )
}

export function TabBar<T extends string>({
  value,
  tabs,
  onChange,
  label,
}: {
  value: T
  tabs: { value: T; label: string }[]
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div role="tablist" aria-label={label} className="-mx-5 mt-4 overflow-x-auto px-5 no-scrollbar">
      <div className="flex gap-2">
        {tabs.map((tab) => {
          const active = tab.value === value
          return (
            <button
              key={tab.value}
              role="tab"
              type="button"
              aria-selected={active}
              onClick={() => onChange(tab.value)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                active
                  ? 'border-accent bg-accent text-accent-ink'
                  : 'border-line bg-surface text-muted hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export function Toast({
  message,
  onDone,
  tone = 'default',
}: {
  message: string
  onDone: () => void
  tone?: 'default' | 'danger'
}) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 2600)
    return () => window.clearTimeout(timer)
  }, [message, onDone])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-24 z-50 flex justify-center px-5">
      <div
        role="status"
        className={`anim-rise pointer-events-auto rounded-full border px-4 py-2 text-xs font-bold shadow-xl ${
          tone === 'danger'
            ? 'border-danger/40 bg-surface text-danger'
            : 'border-accent/40 bg-surface text-ink'
        }`}
      >
        {message}
      </div>
    </div>
  )
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  onConfirm,
  onCancel,
  danger,
}: {
  open: boolean
  title: string
  body?: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  danger?: boolean
}) {
  const { t } = useI18n()
  if (!open) return null
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center px-6">
      <button type="button" aria-label="close" onClick={onCancel} className="absolute inset-0 bg-black/60" />
      <div role="alertdialog" aria-modal="true" className="anim-rise card relative w-full max-w-sm p-5">
        <p className="text-sm font-extrabold">{title}</p>
        {body ? <p className="mt-2 text-xs leading-relaxed text-muted">{body}</p> : null}
        <div className="mt-5 flex gap-2">
          <Button variant="ghost" full onClick={onCancel}>
            {t.common.cancel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} full onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

export function ScreenHeader({
  title,
  subtitle,
  back,
  action,
}: {
  title: string
  subtitle?: string
  back?: () => void
  action?: ReactNode
}) {
  return (
    <header className="flex items-start justify-between gap-3 pt-6">
      <div className="min-w-0">
        {back ? (
          <button
            type="button"
            onClick={back}
            className="mb-2 inline-flex items-center gap-1 text-[11px] font-bold text-muted transition hover:text-ink"
          >
            <span aria-hidden="true" className="rtl:rotate-180">←</span>
          </button>
        ) : null}
        <h1 className="text-[26px] font-extrabold leading-tight tracking-tight">{title}</h1>
        {subtitle ? <p className="mt-1 text-xs leading-relaxed text-muted">{subtitle}</p> : null}
      </div>
      {action}
    </header>
  )
}
