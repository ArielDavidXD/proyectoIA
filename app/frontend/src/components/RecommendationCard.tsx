import { useState } from 'react'
import type { DebugValue, ScoredMovie } from '../types'
import { isMethodKey, methodMeta } from '../theme'
import { Badge, cx } from './ui'

const DEBUG_LABELS: Record<string, string> = {
  formula: 'Fórmula con valores sustituidos',
  formula_values: 'Fórmula con valores sustituidos',
  vector_x: 'Vector X de características',
  x: 'Vector X',
  user_vector: 'Vector del usuario',
  latent_factors: 'Factores latentes del usuario',
  user_factors: 'Factores latentes del usuario',
  item_factors: 'Factores del ítem',
  raw_score: 'Puntuación cruda',
  score: 'Puntuación cruda',
  elapsed_ms: 'Tiempo de cómputo',
  fallback: 'Respaldo',
  knn_fallback: 'Respaldo de k-NN',
  neighbours: 'Vecinos',
  neighbors: 'Vecinos',
}

function prettyJson(value: unknown): string {
  return JSON.stringify(value, null, 2) ?? '—'
}

function humanizeKey(key: string): string {
  return key.replace(/[_-]/g, ' ').replace(/^./, (letter) => letter.toUpperCase())
}

function DebugPanel({ debug, elapsedMs }: { debug: DebugValue; elapsedMs: number }) {
  const entries =
    debug !== null && typeof debug === 'object' && !Array.isArray(debug)
      ? Object.entries(debug as Record<string, unknown>)
      : null

  return (
    <details className="mt-3 rounded-lg border border-dashed border-hairline bg-canvas/60 dark:border-hairline-dark dark:bg-black/20">
      <summary className="cursor-pointer list-none px-3 py-2 text-xs font-medium text-subtle marker:hidden dark:text-subtle-dark">
        <span aria-hidden="true" className="mr-1.5 text-brand dark:text-brand-light">
          ▸
        </span>
        Bajo el capó · datos crudos
      </summary>
      <div className="space-y-2 border-t border-hairline px-3 py-3 dark:border-hairline-dark">
        <p className="text-[11px] text-subtle dark:text-subtle-dark">
          Tiempo informado por la API: {elapsedMs} ms. Los valores son los enviados por el backend; la interfaz no los calcula.
        </p>
        {entries ? (
          entries.map(([key, value]) => (
            <details key={key} className="rounded border border-hairline/70 dark:border-hairline-dark">
              <summary className="cursor-pointer px-2 py-1.5 text-[11px] font-medium text-ink dark:text-parchment">
                {DEBUG_LABELS[key] ?? humanizeKey(key)}
              </summary>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words border-t border-hairline/70 px-2 py-2 text-[10px] leading-relaxed text-subtle dark:border-hairline-dark dark:text-subtle-dark">
                {prettyJson(value)}
              </pre>
            </details>
          ))
        ) : (
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded border border-hairline/70 px-2 py-2 text-[10px] leading-relaxed text-subtle dark:border-hairline-dark dark:text-subtle-dark">
            {prettyJson(debug)}
          </pre>
        )}
        {entries && (
          <details className="rounded border border-hairline/70 dark:border-hairline-dark">
            <summary className="cursor-pointer px-2 py-1.5 text-[11px] font-medium text-ink dark:text-parchment">
              JSON completo
            </summary>
            <pre className="max-h-56 overflow-auto whitespace-pre-wrap break-words border-t border-hairline/70 px-2 py-2 text-[10px] leading-relaxed text-subtle dark:border-hairline-dark dark:text-subtle-dark">
              {prettyJson(debug)}
            </pre>
          </details>
        )}
      </div>
    </details>
  )
}

interface RecommendationCardProps {
  item: ScoredMovie
  methodKey: string
  elapsedMs: number
  overlapIds: number[]
  underTheHood: boolean
  hit?: boolean
  rank: number
  overlapCount?: number
}

export function RecommendationCard({
  item,
  methodKey,
  elapsedMs,
  overlapIds,
  underTheHood,
  hit,
  rank,
  overlapCount,
}: RecommendationCardProps) {
  const [whyOpen, setWhyOpen] = useState(false)
  const safeKey = isMethodKey(methodKey) ? methodKey : 'popularidad'
  const meta = methodMeta(methodKey)
  const overlaps = item.overlap || overlapIds.includes(item.id)
  const whyId = `why-${methodKey}-${item.id}-${rank}`

  return (
    <li
      className="animate-fade-in overflow-hidden rounded-xl border border-hairline bg-white/60 dark:border-hairline-dark dark:bg-white/[0.03]"
      style={{ borderTop: `2px solid var(--method-${safeKey})` }}
    >
      <div className="flex gap-3 p-3">
        <div
          aria-hidden="true"
          className="flex h-20 w-12 shrink-0 flex-col items-center justify-between rounded-md py-1.5"
          style={{
            background: `linear-gradient(170deg, color-mix(in srgb, var(--method-${safeKey}) 24%, transparent), color-mix(in srgb, var(--method-${safeKey}) 5%, transparent))`,
          }}
        >
          <span
            className="font-serif text-2xl font-bold leading-none tabular-nums"
            style={{ color: `var(--method-${safeKey})` }}
          >
            {rank}
          </span>
          <span
            className="text-[9px] font-semibold uppercase tracking-widest tabular-nums"
            style={{ color: `var(--method-${safeKey})` }}
          >
            {item.year ?? '—'}
          </span>
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <p className="min-w-0 text-sm font-semibold leading-snug text-ink dark:text-parchment">{item.title}</p>
            <span
              className="shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums"
              style={{
                color: `var(--method-${safeKey})`,
                borderColor: `color-mix(in srgb, var(--method-${safeKey}) 45%, transparent)`,
                background: `color-mix(in srgb, var(--method-${safeKey}) 8%, transparent)`,
              }}
              title="Puntuación devuelta por la API"
            >
              {Number(item.score).toFixed(3)}
            </span>
          </div>
          {item.genres.length > 0 && (
            <div className="mt-1 flex flex-wrap items-center gap-1">
              {item.genres.slice(0, 3).map((genre) => (
                <span
                  key={genre}
                  className="rounded-full bg-black/[0.045] px-1.5 py-px text-[10px] leading-4 text-subtle dark:bg-white/10 dark:text-subtle-dark"
                >
                  {genre}
                </span>
              ))}
              {item.genres.length > 3 && (
                <span className="text-[10px] leading-4 text-subtle dark:text-subtle-dark">
                  +{item.genres.length - 3}
                </span>
              )}
            </div>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {overlaps && (
              <Badge tone="accent" title="Esta película aparece en más de un método">
                {overlapCount !== undefined ? `En ${overlapCount} métodos` : 'Coincide en varios métodos'}
              </Badge>
            )}
            {hit === true && <Badge tone="success">Acertó</Badge>}
            <button
              type="button"
              aria-expanded={whyOpen}
              aria-controls={whyId}
              onClick={() => setWhyOpen((open) => !open)}
              className="rounded text-[11px] font-semibold text-brand underline decoration-brand/40 underline-offset-2 hover:decoration-brand dark:text-brand-light dark:decoration-brand-light/40"
            >
              {whyOpen ? 'Ocultar por qué' : '¿Por qué?'}
            </button>
          </div>

          {whyOpen && (
            <p
              id={whyId}
              className="mt-2 animate-fade-in border-l-2 border-brand/30 pl-2.5 text-xs leading-relaxed text-subtle dark:border-brand-light/40 dark:text-subtle-dark"
            >
              {item.why}
            </p>
          )}

          {underTheHood && item.debug !== undefined && (
            <DebugPanel debug={item.debug} elapsedMs={elapsedMs} />
          )}
          {underTheHood && item.debug === undefined && (
            <p className="mt-2 text-[11px] italic text-subtle dark:text-subtle-dark">
              El backend no envió datos de depuración para {meta.label}.
            </p>
          )}
        </div>
      </div>
    </li>
  )
}

export function MethodLegendDot({ methodKey }: { methodKey: string }) {
  const safeKey = isMethodKey(methodKey) ? methodKey : 'popularidad'
  return (
    <span
      aria-hidden="true"
      className={cx('inline-block h-2 w-2 shrink-0 rounded-full')}
      style={{ backgroundColor: `var(--method-${safeKey})` }}
    />
  )
}
