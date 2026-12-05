import { useState } from 'react'
import { useI18n } from '../i18n/I18nProvider'
import { Button } from './ui'
import { ScanError, testGeminiConnection, type GeminiConnectionResult, type ScanDiagnostics } from '../lib/ai'

/** Hebrew/English text for every provider failure code, no stack traces. */
export function scanErrorMessage(code: string, t: Record<string, string>): string {
  switch (code) {
    case 'no-key':
      return t.errorNoKey
    case 'no-consent':
      return t.errorNoConsent
    case 'no-provider':
      return t.errorNoProvider
    case 'rate-limit':
      return t.errorRateLimit
    case 'timeout':
      return t.errorTimeout
    case 'bad-request':
      return t.errorBadRequest
    case 'auth':
      return t.errorAuth
    case 'forbidden':
      return t.errorForbidden
    case 'model-not-found':
      return t.errorModelNotFound
    case 'server':
      return t.errorServer
    case 'blocked':
      return t.errorBlocked
    case 'invalid-response':
      return t.errorInvalid
    case 'unsupported-image':
      return t.errorImage
    default:
      return t.errorNetwork
  }
}

export function diagnosticsLines(diagnostics: ScanDiagnostics, t: Record<string, string>): string[] {
  return [
    `${t.diagnosticsEndpoint}: ${diagnostics.endpoint}`,
    `${t.diagnosticsModel}: ${diagnostics.model}`,
    `${t.diagnosticsStatus}: ${diagnostics.status === null ? '—' : diagnostics.status}`,
    `${t.diagnosticsDuration}: ${diagnostics.durationMs} ms`,
    `${t.diagnosticsPayload}: ${diagnostics.requestBytes} B → ${diagnostics.responseBytes} B`,
    `${t.diagnosticsErrorCode}: ${diagnostics.errorStatus ?? '—'}`,
    `${t.diagnosticsErrorMessage}: ${diagnostics.errorMessage ?? '—'}`,
    `${t.diagnosticsOnline}: ${diagnostics.online ? t.diagnosticsYes : t.diagnosticsNo}`,
    `${t.diagnosticsTime}: ${diagnostics.at}`,
  ]
}

/** Renders the safe, key-free diagnostics of a failed scan. */
export function ScanDiagnosticsBlock({
  diagnostics,
  t,
}: {
  diagnostics: ScanDiagnostics
  t: Record<string, string>
}) {
  const [copied, setCopied] = useState(false)
  const lines = diagnosticsLines(diagnostics, t)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(lines.join('\n'))
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      setCopied(false)
    }
  }
  return (
    <details className="mt-2 rounded-xl border border-line bg-elevated p-2.5">
      <summary className="cursor-pointer text-[11px] font-bold text-muted">
        {t.diagnosticsTitle}
      </summary>
      <p className="mt-1.5 text-[10px] leading-relaxed text-muted">{t.diagnosticsHint}</p>
      <pre
        dir="ltr"
        className="mt-2 overflow-x-auto rounded-lg bg-surface p-2 text-[10px] leading-relaxed text-ink"
      >
        {lines.join('\n')}
      </pre>
      <Button variant="ghost" onClick={() => void copy()}>
        {copied ? t.diagnosticsCopied : t.diagnosticsCopy}
      </Button>
    </details>
  )
}

/**
 * "Test connection" — verifies the key with ListModels and a tiny real
 * multimodal request, then offers the models the key can actually use.
 */
export function AiConnectionTester({
  apiKey,
  model,
  onUseModel,
}: {
  apiKey: string
  model: string
  onUseModel?: (model: string) => void
}) {
  const { t } = useI18n()
  const [testing, setTesting] = useState(false)
  const [result, setResult] = useState<GeminiConnectionResult | null>(null)

  const run = async () => {
    setTesting(true)
    setResult(null)
    try {
      const outcome = await testGeminiConnection(apiKey, model)
      setResult(outcome)
      if (outcome.ok && onUseModel && outcome.model !== model) onUseModel(outcome.model)
    } catch (cause) {
      const detail = cause instanceof ScanError ? cause.message : String(cause)
      setResult({
        ok: false,
        model,
        latencyMs: 0,
        models: [],
        code: cause instanceof ScanError ? cause.code : 'network',
        message: detail,
        diagnostics: {
          endpoint: 'generativelanguage.googleapis.com',
          model,
          status: null,
          durationMs: 0,
          requestBytes: 0,
          responseBytes: 0,
          errorStatus: null,
          errorMessage: detail.slice(0, 120),
          online: typeof navigator === 'undefined' ? true : navigator.onLine,
          at: new Date().toISOString(),
        },
      })
    } finally {
      setTesting(false)
    }
  }

  return (
    <div className="space-y-2">
      <Button full variant="ghost" disabled={testing || !apiKey.trim()} onClick={() => void run()}>
        {testing ? t.scanner.testingConnection : t.scanner.testConnection}
      </Button>
      {!apiKey.trim() ? (
        <p className="text-[10px] leading-relaxed text-muted">{t.scanner.testNeedsKey}</p>
      ) : null}
      {result ? (
        <div
          className={`rounded-xl border p-2.5 ${
            result.ok ? 'border-accent/40 bg-accent-soft' : 'border-danger/40 bg-danger/5'
          }`}
        >
          <p className={`text-[11px] font-bold ${result.ok ? 'text-accent' : 'text-danger'}`}>
            {result.ok
              ? `${t.scanner.testOk} · ${result.model} · ${result.latencyMs} ms`
              : scanErrorMessage(result.code ?? 'network', t.scanner)}
          </p>
          {!result.ok && result.message ? (
            <p dir="ltr" className="mt-1 break-words text-[10px] leading-relaxed text-muted">
              {result.message}
            </p>
          ) : null}
          {result.models.length > 0 ? (
            <div className="mt-2">
              <p className="text-[10px] font-bold text-muted">{t.scanner.discoveredModels}</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {result.models.slice(0, 8).map((entry) => (
                  <button
                    key={entry}
                    type="button"
                    onClick={() => onUseModel?.(entry)}
                    className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                      entry === result.model
                        ? 'border-accent bg-accent text-accent-ink'
                        : 'border-line text-muted'
                    }`}
                  >
                    {entry}
                  </button>
                ))}
              </div>
            </div>
          ) : null}
          {!result.ok ? <ScanDiagnosticsBlock diagnostics={result.diagnostics} t={t.scanner} /> : null}
        </div>
      ) : null}
    </div>
  )
}
