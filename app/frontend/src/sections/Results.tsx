import { useEffect, useState } from 'react'
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { errorMessage, getResults } from '../api'
import { methodColor, methodMeta } from '../theme'
import type { HypothesisStatus, MetricStat, ResultsResponse } from '../types'
import { Badge, Button, EmptyState, ErrorState, SectionHeading, Skeleton } from '../components/ui'

interface ResultsProps {
  dark: boolean
}

type ChartRow = { k: string; [key: string]: string | number | null }

interface ChartMethod {
  key: string
  name: string
  color: string
}

interface TooltipEntry {
  dataKey?: string | number
  value?: string | number | null
}

function NdcgsTooltip({
  active,
  payload,
  label,
  methods,
}: {
  active?: boolean
  payload?: readonly TooltipEntry[]
  label?: string | number
  methods: ChartMethod[]
}) {
  if (!active || !payload?.length) return null
  return (
    <div className="rounded-lg border border-hairline bg-canvas px-3 py-2 text-xs shadow-xl dark:border-hairline-dark dark:bg-night">
      <p className="mb-1.5 font-semibold text-ink dark:text-parchment">k = {label}</p>
      <ul className="space-y-1">
        {methods.map((method) => {
          const entry = payload.find((item) => String(item.dataKey) === `${method.key}Mean`)
          if (!entry || entry.value === null || entry.value === undefined) return null
          return (
            <li key={method.key} className="flex items-center justify-between gap-4">
              <span className="flex items-center gap-1.5 text-subtle dark:text-subtle-dark">
                <span className="h-2 w-2 rounded-full" style={{ backgroundColor: method.color }} />
                {method.name}
              </span>
              <span className="font-semibold tabular-nums text-ink dark:text-parchment">
                {Number(entry.value).toFixed(3)}
              </span>
            </li>
          )
        })}
      </ul>
      <p className="mt-1.5 text-[10px] text-subtle dark:text-subtle-dark">Media ± desviación en la gráfica</p>
    </div>
  )
}

const fmt = (value: number) => Number(value).toFixed(3)
const fmtAlpha = (value: number) => value.toFixed(4).replace('.', ',')

const statusTone: Record<HypothesisStatus, 'neutral' | 'success' | 'danger'> = {
  Pendiente: 'neutral',
  Confirmada: 'success',
  Rechazada: 'danger',
}

function MetricsTable({
  title,
  data,
  methods,
  kValues,
}: {
  title: string
  data: Record<string, Record<string, MetricStat>>
  methods: ChartMethod[]
  kValues: string[]
}) {
  return (
    <section className="surface overflow-hidden" aria-label={`Tabla de ${title}`}>
      <header className="border-b border-hairline px-4 py-3 dark:border-hairline-dark">
        <h3 className="font-serif text-lg text-ink dark:text-parchment">{title}</h3>
        <p className="muted text-[11px]">media ± desviación estándar · n = repeticiones</p>
      </header>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[32rem] border-collapse text-sm">
          <thead>
            <tr className="border-b border-hairline text-left dark:border-hairline-dark">
              <th scope="col" className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-subtle dark:text-subtle-dark">
                k
              </th>
              {methods.map((method) => (
                <th key={method.key} scope="col" className="px-4 py-2.5 text-xs font-semibold">
                  <span className="flex items-center gap-1.5" style={{ color: method.color }}>
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: method.color }} />
                    {method.name}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {kValues.map((k) => (
              <tr key={k} className="border-b border-hairline/70 last:border-0 dark:border-hairline-dark/70">
                <th scope="row" className="px-4 py-3 text-left font-semibold tabular-nums text-ink dark:text-parchment">
                  {k}
                </th>
                {methods.map((method) => {
                  const stat = data[method.key]?.[k]
                  return (
                    <td key={method.key} className="px-4 py-3 align-top tabular-nums text-ink dark:text-parchment">
                      {stat ? (
                        <>
                          <span className="font-semibold">{fmt(stat.mean)}</span>
                          <span className="muted"> ± {fmt(stat.std)}</span>
                          <span className="muted mt-0.5 block text-[10px]">n = {stat.n}</span>
                        </>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

export function Results({ dark }: ResultsProps) {
  const [data, setData] = useState<ResultsResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    getResults(controller.signal)
      .then((response) => {
        setData(response)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [reloadToken])

  if (loading) {
    return (
      <div className="mx-auto max-w-content px-5 pb-28 pt-10 sm:px-8">
        <SectionHeading eyebrow="Evidencia" title="Resultados del experimento" headingId="resultados-titulo" />
        <div className="space-y-5" aria-label="Cargando resultados">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-80 w-full" />
          <div className="grid gap-5 lg:grid-cols-2">
            <Skeleton className="h-64 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
        </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="mx-auto max-w-content px-5 pb-28 pt-10 sm:px-8">
        <SectionHeading eyebrow="Evidencia" title="Resultados del experimento" headingId="resultados-titulo" />
        <ErrorState
          message={error ?? 'No se recibió respuesta de /api/results.'}
          onRetry={() => setReloadToken((value) => value + 1)}
        />
      </div>
    )
  }

  const hasData =
    data.available &&
    (data.k_values.length > 0 ||
      Object.keys(data.ndcg).length > 0 ||
      Object.keys(data.recall).length > 0)

  if (!hasData) {
    return (
      <div className="mx-auto max-w-content px-5 pb-28 pt-10 sm:px-8">
        <SectionHeading
          eyebrow="Evidencia"
          title="Resultados del experimento"
          description="Las cifras se cargan desde la API; no se muestran valores de ejemplo."
          headingId="resultados-titulo"
        />
        <EmptyState
          title="Pendiente de ejecutar el experimento"
          description="Cuando los resultados estén disponibles, aparecerán aquí las gráficas, las tablas y el contraste de hipótesis."
          action={
            <Button variant="secondary" size="sm" onClick={() => setReloadToken((value) => value + 1)}>
              Volver a comprobar
            </Button>
          }
        />
      </div>
    )
  }

  const methods: ChartMethod[] =
    data.methods.length > 0
      ? data.methods.map((method) => ({ key: method.key, name: method.name, color: methodColor(method.key, dark) }))
      : Object.keys(data.ndcg).map((key) => ({ key, name: methodMeta(key).label, color: methodColor(key, dark) }))

  const kValues = Array.from(
    new Set([
      ...data.k_values.map(String),
      ...Object.keys(data.ndcg).flatMap((key) => Object.keys(data.ndcg[key] ?? {})),
      ...Object.keys(data.recall).flatMap((key) => Object.keys(data.recall[key] ?? {})),
    ]),
  ).sort((a, b) => Number(a) - Number(b))

  const chartData: ChartRow[] = kValues.map((k) => {
    const row: ChartRow = { k }
    for (const method of methods) {
      const stat = data.ndcg[method.key]?.[k]
      if (!stat) continue
      const mean = Number(stat.mean)
      const std = Number(stat.std)
      row[`${method.key}Mean`] = mean
      row[`${method.key}Lo`] = mean - std
      row[`${method.key}Band`] = 2 * std
    }
    return row
  })

  const wilcoxonEntries = [...data.wilcoxon].sort(
    (a, b) => a.k - b.k || a.familia.localeCompare(b.familia),
  )
  const alpha = wilcoxonEntries[0]?.alpha ?? 0.0125
  const generatedAt = data.generated_at
    ? new Intl.DateTimeFormat('es-ES', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(data.generated_at))
    : null

  return (
    <div className="mx-auto max-w-content space-y-8 px-5 pb-28 pt-10 sm:px-8">
      <SectionHeading
        eyebrow="Evidencia"
        title="Resultados del experimento"
        description="NDCG@10 es la métrica principal; Recall@10 y Wilcoxon completan el contraste. Todos los valores proceden de /api/results."
        headingId="resultados-titulo"
      />

      <div className="flex flex-wrap items-center gap-2 text-xs text-subtle dark:text-subtle-dark">
        <Badge tone="accent">NDCG@10 · métrica principal</Badge>
        {generatedAt && <span>Generado: {generatedAt}</span>}
        {data.seeds.length > 0 && <span>Seeds: {data.seeds.join(', ')}</span>}
      </div>

      <section className="surface p-4 sm:p-6" aria-labelledby="grafica-titulo">
        <h2 id="grafica-titulo" className="font-serif text-2xl text-ink dark:text-parchment">
          NDCG@10 según el tamaño del historial
        </h2>
        <p className="muted mt-1 text-xs">Línea: media · banda: ±1 desviación estándar</p>
        <div className="mt-6 h-72 w-full sm:h-96" role="img" aria-label="Gráfica de NDCG@10 frente a k para los métodos evaluados">
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={chartData} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="currentColor" className="text-hairline dark:text-hairline-dark" vertical={false} />
              <XAxis dataKey="k" tick={{ fontSize: 11 }} stroke="currentColor" className="text-subtle dark:text-subtle-dark" />
              <YAxis domain={[0, 1]} tick={{ fontSize: 11 }} stroke="currentColor" className="text-subtle dark:text-subtle-dark" />
              <RechartsTooltip
                cursor={{ stroke: 'currentColor', strokeDasharray: '3 3' }}
                content={<NdcgsTooltip methods={methods} />}
              />
              {methods.map((method) => (
                <Area
                  key={`${method.key}-base`}
                  type="monotone"
                  dataKey={`${method.key}Lo`}
                  stackId={`band-${method.key}`}
                  stroke="none"
                  fill="transparent"
                  isAnimationActive={false}
                />
              ))}
              {methods.map((method) => (
                <Area
                  key={`${method.key}-band`}
                  type="monotone"
                  dataKey={`${method.key}Band`}
                  stackId={`band-${method.key}`}
                  stroke="none"
                  fill={method.color}
                  fillOpacity={0.12}
                  isAnimationActive={false}
                />
              ))}
              {methods.map((method) => (
                <Line
                  key={`${method.key}-line`}
                  type="monotone"
                  dataKey={`${method.key}Mean`}
                  stroke={method.color}
                  strokeWidth={2}
                  dot={{ r: 2.5, strokeWidth: 0, fill: method.color }}
                  activeDot={{ r: 4 }}
                  connectNulls={false}
                  isAnimationActive={false}
                />
              ))}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2" aria-label="Leyenda de métodos">
          {methods.map((method) => (
            <li key={method.key} className="flex items-center gap-2 text-xs text-subtle dark:text-subtle-dark">
              <span className="h-0.5 w-5" style={{ backgroundColor: method.color }} />
              {method.name}
            </li>
          ))}
        </ul>
      </section>

      <div className="grid gap-5 xl:grid-cols-2">
        <MetricsTable title="NDCG@10" data={data.ndcg} methods={methods} kValues={kValues} />
        <MetricsTable title="Recall@10" data={data.recall} methods={methods} kValues={kValues} />
      </div>

      <section className="surface overflow-hidden" aria-labelledby="wilcoxon-titulo">
        <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-hairline px-4 py-3 dark:border-hairline-dark">
          <h2 id="wilcoxon-titulo" className="font-serif text-xl text-ink dark:text-parchment">
            Wilcoxon pareado: valores p por comparación
          </h2>
          <span className="text-xs text-subtle dark:text-subtle-dark">
            α = {fmtAlpha(alpha)} · Bonferroni (0,05 / 4 familias)
          </span>
        </header>
        <p className="border-b border-hairline/70 px-4 py-2 text-[11px] text-subtle dark:border-hairline-dark/70 dark:text-subtle-dark">
          Observaciones emparejadas por usuario y semilla: cada usuario aporta una observación por
          semilla y método.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[40rem] border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline text-left dark:border-hairline-dark">
                {['k', 'Familia', 'Método A', 'Método B', 'p_value', 'n'].map((heading) => (
                  <th key={heading} scope="col" className="px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-subtle dark:text-subtle-dark">
                    {heading}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {wilcoxonEntries.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-sm text-subtle dark:text-subtle-dark">
                    Pendiente de ejecutar el experimento
                  </td>
                </tr>
              ) : (
                wilcoxonEntries.map((entry) => (
                  <tr key={`${entry.familia}-${entry.k}`} className="border-b border-hairline/70 last:border-0 dark:border-hairline-dark/70">
                    <th scope="row" className="px-4 py-3 text-left font-semibold tabular-nums text-ink dark:text-parchment">{entry.k}</th>
                    <td className="px-4 py-3">
                      <Badge tone="accent">{entry.familia}</Badge>
                    </td>
                    <td className="px-4 py-3 text-ink dark:text-parchment">{methodMeta(entry.method_a).label}</td>
                    <td className="px-4 py-3 text-ink dark:text-parchment">{methodMeta(entry.method_b).label}</td>
                    <td className="px-4 py-3 tabular-nums text-ink dark:text-parchment">
                      <span className="font-semibold">{fmt(entry.p_value)}</span>
                      {entry.p_value < entry.alpha && (
                        <span className="muted ml-2 text-[10px]">p &lt; α</span>
                      )}
                    </td>
                    <td className="px-4 py-3 tabular-nums text-subtle dark:text-subtle-dark">{entry.n}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="hipotesis-titulo">
        <h2 id="hipotesis-titulo" className="mb-1 font-serif text-2xl text-ink dark:text-parchment">
          Hipótesis
        </h2>
        <p className="muted mb-4 text-xs">
          Cuatro hipótesis, una por familia de comparación. H1: el demográfico supera a la
          popularidad con poco o ningún historial (k = 0 y k = 1). H2: SVD supera a la popularidad
          con k ≥ 5 y mejora conforme crece k. H3: el híbrido supera a SVD al añadir la información
          demográfica. H4: el híbrido es competitivo en todos los escenarios (alcanza o supera a su
          mejor componente). Criterio estricto: cada hipótesis debe cumplirse en todos los k
          evaluados.
        </p>
        <div className="grid gap-4 md:grid-cols-2">
          {(['H1', 'H2', 'H3', 'H4'] as const).map((key) => {
            const hypothesis = data.hypotheses[key]
            if (!hypothesis) return null
            return (
              <article
                key={key}
                className={key === 'H3' || key === 'H4' ? 'surface p-5 md:col-span-2' : 'surface p-5'}
              >
                <div className="flex items-center justify-between gap-3">
                  <h3 className="font-serif text-xl text-ink dark:text-parchment">{key}</h3>
                  <Badge tone={statusTone[hypothesis.status]}>{hypothesis.status}</Badge>
                </div>
                <p className="muted mt-3 text-sm leading-relaxed">{hypothesis.detail}</p>
              </article>
            )
          })}
        </div>
      </section>
    </div>
  )
}
