import type { ReactNode } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { CheckIcon } from './icons'

export function StageScreen({
  stage,
  title,
  subtitle,
  features,
  footer,
  extra,
}: {
  stage: number
  title: string
  subtitle: string
  features: string[]
  footer: string
  extra?: ReactNode
}) {
  const { t } = useI18n()

  return (
    <div className="mx-auto w-full max-w-md px-5 pb-6">
      <header className="pt-8">
        <span className="chip">
          {t.common.stage} {stage} · {t.common.comingSoon}
        </span>
        <h1 className="mt-3 text-[28px] font-extrabold leading-tight tracking-tight">{title}</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted">{subtitle}</p>
      </header>

      {extra ? <div className="mt-5">{extra}</div> : null}

      <ul className="card mt-5 divide-y divide-line">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-3 p-4">
            <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-accent-soft text-accent">
              <CheckIcon className="size-3.5" />
            </span>
            <p className="text-sm leading-relaxed">{feature}</p>
          </li>
        ))}
      </ul>

      <p className="mt-4 px-1 text-[11px] leading-relaxed text-muted">{footer}</p>
    </div>
  )
}
