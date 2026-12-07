import { useEffect, useState } from 'react'
import { errorMessage, getConfig, getTestUsers, postSimulate } from '../api'
import { DEFAULT_K_VALUES, methodMeta } from '../theme'
import type { ConfigResponse, SimulationMethod, SimulationResponse, TestUser } from '../types'
import { RecommendationCard, MethodLegendDot } from '../components/RecommendationCard'
import { Badge, Button, EmptyState, ErrorState, SectionHeading, Skeleton, cx } from '../components/ui'

interface LabProps {
  underTheHood: boolean
}

const formatMetric = (value: number) => Number(value).toFixed(3)

export function Lab({ underTheHood }: LabProps) {
  const [config, setConfig] = useState<ConfigResponse | null>(null)
  const [users, setUsers] = useState<TestUser[]>([])
  const [totalUsers, setTotalUsers] = useState(0)
  const [selectedUser, setSelectedUser] = useState<number | null>(null)
  const [k, setK] = useState(1)
  const [seed, setSeed] = useState(0)
  const [result, setResult] = useState<SimulationResponse | null>(null)
  const [loadingData, setLoadingData] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [activeMethod, setActiveMethod] = useState<string>('')
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setLoadingData(true)
    Promise.all([getConfig(controller.signal), getTestUsers(controller.signal)])
      .then(([configuration, testUsers]) => {
        setConfig(configuration)
        setUsers(testUsers.items)
        setTotalUsers(testUsers.total)
        const first = testUsers.items.find((user) => user.eligible) ?? testUsers.items[0]
        if (first) setSelectedUser(first.user_id)
        const configuredK = configuration.k_values.filter((value) => DEFAULT_K_VALUES.includes(value))
        setK(configuredK[0] ?? DEFAULT_K_VALUES[0])
        setSeed(configuration.default_seed)
        setError(null)
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setError(errorMessage(err))
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingData(false)
      })
    return () => controller.abort()
  }, [reloadToken])

  const kValues = [0, ...(config && config.k_values.length > 0 ? config.k_values : DEFAULT_K_VALUES)]
  const seeds = config?.seeds ?? []
  const seedOptions = seeds.includes(seed) ? seeds : [seed, ...seeds]

  const simulate = async () => {
    if (selectedUser === null) return
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const response = await postSimulate({ user_id: selectedUser, k, seed })
      setResult(response)
      const keys = Object.keys(response.methods)
      setActiveMethod(keys[0] ?? '')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const methodKeys = result ? Object.keys(result.methods) : []
  const activeKey = methodKeys.includes(activeMethod) ? activeMethod : methodKeys[0] ?? ''
  const hiddenRelevant = result?.hidden.filter((item) => item.relevant) ?? []
  const hasAnyResult = result && methodKeys.some((key) => (result.methods[key]?.items.length ?? 0) > 0)

  return (
    <div className="mx-auto max-w-content px-5 pb-28 pt-10 sm:px-8">
      <SectionHeading
        eyebrow="Laboratorio controlado"
        title="Simular con usuarios reales"
        description="Elegimos un usuario de MovieLens, le mostramos solo k valoraciones y comprobamos si cada método acierta entre 10 recomendaciones. Con k = 0 solo participan popularidad y demográfico (H1); SVD participa con k ≥ 1 y el híbrido también (H3 y H4). Demográfico e híbrido usan la edad y el sexo reales del usuario simulado."
        headingId="laboratorio-titulo"
      />

      <section className="surface mb-8 p-5 sm:p-6" aria-label="Parámetros de la simulación">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
          <div className="lg:col-span-2">
            <label htmlFor="lab-user" className="text-xs font-semibold text-ink dark:text-parchment">
              Usuario de prueba
            </label>
            <select
              id="lab-user"
              value={selectedUser ?? ''}
              onChange={(event) => setSelectedUser(event.target.value === '' ? null : Number(event.target.value))}
              disabled={loadingData || users.length === 0}
              className="mt-1.5 w-full rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-sm text-ink disabled:opacity-50 dark:border-hairline-dark dark:bg-black/20 dark:text-parchment"
            >
              {users.length === 0 && <option value="">Sin usuarios disponibles</option>}
              {users.map((user) => (
                <option key={user.user_id} value={user.user_id}>
                  Usuario {user.user_id} · {user.n_ratings} valoraciones{user.eligible ? '' : ' · no elegible'}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="lab-k" className="text-xs font-semibold text-ink dark:text-parchment">
              Historial revelado (k)
            </label>
            <select
              id="lab-k"
              value={k}
              onChange={(event) => setK(Number(event.target.value))}
              disabled={loadingData}
              className="mt-1.5 w-full rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-sm text-ink disabled:opacity-50 dark:border-hairline-dark dark:bg-black/20 dark:text-parchment"
            >
              {kValues.map((value) => (
                <option key={value} value={value}>
                  {value} películas{value === 0 ? ' · solo popularidad y demográfico' : ''}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="lab-seed" className="text-xs font-semibold text-ink dark:text-parchment">
              Semilla
            </label>
            <select
              id="lab-seed"
              value={seed}
              onChange={(event) => setSeed(Number(event.target.value))}
              disabled={loadingData}
              className="mt-1.5 w-full rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-sm text-ink disabled:opacity-50 dark:border-hairline-dark dark:bg-black/20 dark:text-parchment"
            >
              {seedOptions.map((value) => (
                <option key={value} value={value}>
                  seed = {value}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <Button onClick={simulate} disabled={loading || selectedUser === null || loadingData}>
            {loading ? 'Simulando…' : 'Simular'}
          </Button>
          {!loadingData && (
            <span className="muted text-xs">
              {totalUsers} usuarios en el conjunto de prueba · {users.filter((user) => user.eligible).length} elegibles
            </span>
          )}
        </div>
      </section>

      {loadingData && (
        <div className="space-y-4" aria-label="Cargando usuarios de prueba">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-40 w-full" />
        </div>
      )}

      <div aria-live="polite" aria-busy={loading}>
        {error && (
          <div className="mb-5">
            <ErrorState
              message={error}
              onRetry={() => {
                if (loadingData) setReloadToken((value) => value + 1)
                else void simulate()
              }}
            />
          </div>
        )}

        {loading && (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            {methodKeys.length > 0
              ? methodKeys.map((key) => <Skeleton key={key} className="h-80 w-full" />)
              : DEFAULT_K_VALUES.map((value) => <Skeleton key={value} className="h-80 w-full" />)}
          </div>
        )}

        {!loading && !loadingData && !result && !error && (
          <EmptyState
            title="Listo para simular"
            description="Selecciona usuario, k y semilla, y pulsa «Simular» para ver las recomendaciones y sus métricas."
          />
        )}

        {!loading && result && !hasAnyResult && (
          <EmptyState
            title="Pendiente de ejecutar el experimento"
            description="La API no devolvió recomendaciones para esta combinación de usuario, k y semilla."
            action={<Button variant="secondary" size="sm" onClick={simulate}>Reintentar</Button>}
          />
        )}

        {!loading && result && hasAnyResult && (
          <>
            <div className="surface mb-6 grid gap-4 p-5 sm:grid-cols-2 sm:p-6">
              <div>
                <h2 className="font-serif text-lg text-ink dark:text-parchment">Notas reveladas</h2>
                <p className="muted mt-1 text-xs">
                  Usuario {result.user_id} · k = {result.k} · seed = {result.seed}
                </p>
                {result.revealed.length === 0 ? (
                  <p className="muted mt-3 text-sm">Sin notas reveladas.</p>
                ) : (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {result.revealed.map((item, index) => (
                      <li
                        key={`${item.id}-${index}`}
                        className="rounded-lg border border-hairline px-2.5 py-1.5 text-xs dark:border-hairline-dark"
                      >
                        <span className="font-medium text-ink dark:text-parchment">{item.title}</span>
                        <span className="muted ml-1.5 tabular-nums">★ {item.rating}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <div>
                <h2 className="font-serif text-lg text-ink dark:text-parchment">Relevantes ocultos</h2>
                <p className="muted mt-1 text-xs">
                  La API marca {hiddenRelevant.length} películas como relevantes; solo se muestran sus títulos.
                </p>
                {hiddenRelevant.length === 0 ? (
                  <p className="muted mt-3 text-sm">Sin relevantes ocultos.</p>
                ) : (
                  <ul className="mt-3 flex flex-wrap gap-2">
                    {hiddenRelevant.map((item, index) => (
                      <li
                        key={`${item.id}-${index}`}
                        className="rounded-lg border border-emerald-600/30 bg-emerald-600/10 px-2.5 py-1.5 text-xs text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-300"
                      >
                        {item.title}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1 md:hidden" role="tablist" aria-label="Métodos simulados">
              {methodKeys.map((key) => (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={activeKey === key}
                  onClick={() => setActiveMethod(key)}
                  className={cx(
                    'shrink-0 rounded-full border px-3 py-1.5 text-xs font-medium',
                    activeKey === key
                      ? 'border-brand bg-brand text-white dark:border-brand-light dark:bg-brand-light dark:text-night'
                      : 'border-hairline text-subtle dark:border-hairline-dark dark:text-subtle-dark',
                  )}
                >
                  {methodMeta(key).short}
                </button>
              ))}
            </div>

            <div className="hidden gap-4 md:grid md:grid-cols-2 xl:grid-cols-4">
              {methodKeys.map((key) => {
                const method = result.methods[key]
                return method ? <SimulationPanel key={key} methodKey={key} method={method} underTheHood={underTheHood} /> : null
              })}
            </div>
            <div className="md:hidden">
              {result.methods[activeKey] && (
                <SimulationPanel
                  methodKey={activeKey}
                  method={result.methods[activeKey]}
                  underTheHood={underTheHood}
                />
              )}
            </div>

            <p className="muted mt-5 text-xs">
              «Acertó» indica que la película figuraba entre los relevantes ocultos del usuario, según la API.
            </p>
          </>
        )}
      </div>
    </div>
  )
}

interface SimulationPanelProps {
  methodKey: string
  method: SimulationMethod
  underTheHood: boolean
}

function SimulationPanel({ methodKey, method, underTheHood }: SimulationPanelProps) {
  const meta = methodMeta(methodKey)
  return (
    <section className="surface overflow-hidden" aria-label={method.name}>
      <header className="border-b border-hairline px-4 py-3 dark:border-hairline-dark">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2">
            <MethodLegendDot methodKey={methodKey} />
            <h3 className="truncate font-serif text-lg text-ink dark:text-parchment">{method.name}</h3>
          </div>
          <span className="shrink-0 text-[11px] tabular-nums text-subtle dark:text-subtle-dark">{method.elapsed_ms.toFixed(2)} ms</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-black/[0.03] px-2.5 py-2 dark:bg-white/5">
            <p className="text-[10px] uppercase tracking-wide text-subtle dark:text-subtle-dark">NDCG@10</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-ink dark:text-parchment">
              {formatMetric(method.metrics.ndcg10)}
            </p>
          </div>
          <div className="rounded-lg bg-black/[0.03] px-2.5 py-2 dark:bg-white/5">
            <p className="text-[10px] uppercase tracking-wide text-subtle dark:text-subtle-dark">Recall@10</p>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-ink dark:text-parchment">
              {formatMetric(method.metrics.recall10)}
            </p>
          </div>
        </div>
      </header>
      <p className="muted px-4 pt-3 text-[11px] leading-snug">{meta.description}</p>
      {method.items.length === 0 ? (
        <div className="px-4 py-8 text-center text-sm text-subtle dark:text-subtle-dark">
          Pendiente de ejecutar el experimento
        </div>
      ) : (
        <ol className="space-y-2 p-3 sm:p-4">
          {method.items.map((item, index) => (
            <RecommendationCard
              key={`${methodKey}-${item.id}-${index}`}
              item={item}
              methodKey={methodKey}
              elapsedMs={method.elapsed_ms}
              overlapIds={[]}
              underTheHood={underTheHood}
              hit={item.hit}
              rank={index + 1}
            />
          ))}
        </ol>
      )}
      {method.items.length > 0 && (
        <div className="border-t border-hairline px-4 py-3 dark:border-hairline-dark">
          <Badge tone="success">
            {method.items.filter((item) => item.hit).length} aciertos en 10
          </Badge>
        </div>
      )}
    </section>
  )
}
