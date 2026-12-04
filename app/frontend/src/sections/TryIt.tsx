import { useEffect, useMemo, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { errorMessage, postRecommend, searchMovies } from '../api'
import { METHOD_ORDER, methodMeta } from '../theme'
import type { MethodResult, Movie, RecommendResponse, UserProfile } from '../types'
import { RecommendationCard, MethodLegendDot } from '../components/RecommendationCard'
import { Badge, Button, EmptyState, ErrorState, SectionHeading, Skeleton, Stars, cx } from '../components/ui'

interface HistoryEntry {
  movie: Movie
  rating: number
}

interface TryItProps {
  underTheHood: boolean
}

const LEVELS = [0, 1, 5, 10, 20]

function levelFor(k: number): number {
  return [...LEVELS].reverse().find((level) => k >= level) ?? 0
}

function tierText(k: number): string {
  if (k === 0) return 'Sin historial'
  if (k === 1) return 'Una sola película'
  if (k < 5) return 'Historial incipiente'
  if (k < 10) return 'Historial inicial'
  if (k < 20) return 'Historial consistente'
  return 'Historial amplio'
}

interface MethodPanelProps {
  methodKey: string
  method: MethodResult
  overlapIds: number[]
  overlapCounts?: Map<number, number>
  underTheHood: boolean
  compact?: boolean
}

function MethodPanel({ methodKey, method, overlapIds, overlapCounts, underTheHood, compact = false }: MethodPanelProps) {
  const meta = methodMeta(methodKey)
  return (
    <section className="surface overflow-hidden" aria-label={method.name}>
      <header className="flex items-center justify-between gap-2 border-b border-hairline px-4 py-3 dark:border-hairline-dark">
        <div className="flex min-w-0 items-center gap-2">
          <MethodLegendDot methodKey={methodKey} />
          <h3 className="truncate font-serif text-lg text-ink dark:text-parchment">{method.name}</h3>
        </div>
        <span className="shrink-0 text-[11px] tabular-nums text-subtle dark:text-subtle-dark">
          {method.elapsed_ms.toFixed(2)} ms
        </span>
      </header>
      <p className="muted px-4 pt-3 text-[11px] leading-snug">{meta.description}</p>
      {!method.available ? (
        <div className="px-4 py-8 text-center text-sm text-subtle dark:text-subtle-dark">
          {method.reason ?? 'Método no disponible para este historial.'}
        </div>
      ) : method.items.length === 0 ? (
        <div className="px-4 py-8 text-center text-sm text-subtle dark:text-subtle-dark">
          Pendiente de ejecutar el experimento
        </div>
      ) : (
        <ol className={cx('space-y-2 p-3', compact ? '' : 'sm:p-4')}>
          {method.items.map((item, index) => (
            <RecommendationCard
              key={`${methodKey}-${item.id}-${index}`}
              item={item}
              methodKey={methodKey}
              elapsedMs={method.elapsed_ms}
              overlapIds={overlapIds}
              overlapCount={overlapCounts?.get(item.id)}
              underTheHood={underTheHood}
              rank={index + 1}
            />
          ))}
        </ol>
      )}
    </section>
  )
}

export function TryIt({ underTheHood }: TryItProps) {
  const [query, setQuery] = useState('')
  const [suggestions, setSuggestions] = useState<Movie[]>([])
  const [highlight, setHighlight] = useState(0)
  const [searching, setSearching] = useState(false)
  const [searchError, setSearchError] = useState<string | null>(null)
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [activeMethod, setActiveMethod] = useState<string>('popularidad')
  const [age, setAge] = useState('')
  const [sex, setSex] = useState<'M' | 'F' | ''>('')
  const [result, setResult] = useState<RecommendResponse | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const k = history.length
  const currentLevel = levelFor(k)
  const noHistory = k === 0
  const profile: UserProfile | undefined =
    age.trim() !== '' && sex !== '' ? { age: Number(age), sex: sex as 'M' | 'F' } : undefined

  useEffect(() => {
    const term = query.trim()
    if (term.length < 2) {
      setSuggestions([])
      setSearching(false)
      setSearchError(null)
      return
    }

    const controller = new AbortController()
    setSearching(true)
    setSearchError(null)
    const timer = window.setTimeout(() => {
      searchMovies(term, controller.signal)
        .then((response) => {
          setSuggestions(response.items)
          setHighlight(0)
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return
          setSearchError(errorMessage(err))
          setSuggestions([])
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false)
        })
    }, 280)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  useEffect(() => {
    if (noHistory) setActiveMethod('popularidad')
  }, [noHistory])

  const addMovie = (movie: Movie) => {
    setHistory((previous) =>
      previous.some((entry) => entry.movie.id === movie.id)
        ? previous
        : [...previous, { movie, rating: 5 }],
    )
    setQuery('')
    setSuggestions([])
    setResult(null)
    setError(null)
  }

  const setRating = (movieId: number, rating: number) => {
    setHistory((previous) =>
      previous.map((entry) => (entry.movie.id === movieId ? { ...entry, rating } : entry)),
    )
    setResult(null)
  }

  const removeMovie = (movieId: number) => {
    setHistory((previous) => previous.filter((entry) => entry.movie.id !== movieId))
    setResult(null)
  }

  const runRecommendation = async () => {
    setLoading(true)
    setError(null)
    setResult(null)
    try {
      const response = await postRecommend(
        history.map((entry) => ({ movie_id: entry.movie.id, rating: entry.rating })),
        undefined,
        profile,
      )
      setResult(response)
      const keys = Object.keys(response.methods)
      if (keys.length > 0 && !keys.includes(activeMethod)) setActiveMethod(keys[0])
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }

  const onSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlight((value) => Math.min(suggestions.length - 1, value + 1))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlight((value) => Math.max(0, value - 1))
    } else if (event.key === 'Enter' && suggestions[highlight]) {
      event.preventDefault()
      addMovie(suggestions[highlight])
    } else if (event.key === 'Escape') {
      setSuggestions([])
    }
  }

  const methodKeys = result ? Object.keys(result.methods) : METHOD_ORDER
  const visibleKeys = methodKeys.filter((key) => {
    if (key === 'demografico') return k <= 1
    if (k === 0) return key === 'popularidad'
    return true
  })
  const activeKey = visibleKeys.includes(activeMethod) ? activeMethod : visibleKeys[0] ?? 'popularidad'
  const activeMethodData = result?.methods[activeKey]
  const hasAnyResult = result && visibleKeys.some((key) => (result.methods[key]?.items.length ?? 0) > 0)

  const consensus = useMemo(() => {
    const counts = new Map<number, number>()
    const details = new Map<number, { title: string; year: number | null }>()
    if (result) {
      for (const method of Object.values(result.methods)) {
        if (!method.available) continue
        for (const item of method.items) {
          counts.set(item.id, (counts.get(item.id) ?? 0) + 1)
          if (!details.has(item.id)) details.set(item.id, { title: item.title, year: item.year })
        }
      }
    }
    const movies = [...counts.entries()]
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id, count]) => ({ id, count, ...details.get(id)! }))
    return { counts, movies }
  }, [result])

  return (
    <div className="mx-auto max-w-content px-5 pb-28 pt-10 sm:px-8">
      <SectionHeading
        eyebrow="Demostración en vivo"
        title="Probar con tus películas"
        description="Elige unas cuantas películas, puntúalas y descubre qué recomienda cada método. El historial viaja a la API; las cifras mostradas son las que devuelve."
        headingId="probar-titulo"
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <aside className="space-y-5">
          <section className="surface p-5" aria-label="Buscar y puntuar películas">
            <label htmlFor="movie-search" className="text-sm font-semibold text-ink dark:text-parchment">
              Buscar una película
            </label>
            <div className="relative mt-2">
              <input
                id="movie-search"
                type="search"
                role="combobox"
                aria-expanded={suggestions.length > 0}
                aria-controls="movie-suggestions"
                aria-autocomplete="list"
                aria-activedescendant={suggestions[highlight] ? `movie-option-${suggestions[highlight].id}` : undefined}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={onSearchKeyDown}
                placeholder="Escribe un título…"
                autoComplete="off"
                className="w-full rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-sm text-ink placeholder:text-subtle/70 dark:border-hairline-dark dark:bg-black/20 dark:text-parchment dark:placeholder:text-subtle-dark/70"
              />
              {searching && (
                <span className="absolute right-3 top-3 text-xs text-subtle dark:text-subtle-dark" aria-hidden="true">
                  …
                </span>
              )}
              {suggestions.length > 0 && (
                <ul
                  id="movie-suggestions"
                  role="listbox"
                  aria-label="Películas encontradas"
                  className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-hairline bg-canvas p-1 shadow-xl dark:border-hairline-dark dark:bg-night"
                >
                  {suggestions.map((movie, index) => (
                    <li
                      key={movie.id}
                      id={`movie-option-${movie.id}`}
                      role="option"
                      aria-selected={index === highlight}
                      onMouseDown={(event) => {
                        event.preventDefault()
                        addMovie(movie)
                      }}
                      className={cx(
                        'cursor-pointer rounded px-2.5 py-2 text-sm',
                        index === highlight ? 'bg-brand/10 text-brand dark:bg-brand-light/15 dark:text-brand-light' : 'text-ink dark:text-parchment',
                      )}
                    >
                      <span className="font-medium">{movie.title}</span>
                      <span className="muted ml-1 text-xs">
                        {movie.year ?? ''}
                        {movie.genres.length > 0 && ` · ${movie.genres.slice(0, 2).join(', ')}`}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {searchError && (
              <p role="alert" className="mt-2 text-xs text-red-700 dark:text-red-300">
                {searchError}
              </p>
            )}
            {!searching && query.trim().length >= 2 && suggestions.length === 0 && !searchError && (
              <p className="muted mt-2 text-xs">Sin coincidencias para «{query.trim()}».</p>
            )}
            <p className="muted mt-2 text-[11px]">Escribe al menos 2 caracteres. Usa ↑ ↓ y Enter para elegir.</p>
          </section>

          <section className="surface p-5" aria-labelledby="nivel-titulo">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="nivel-titulo" className="font-serif text-lg text-ink dark:text-parchment">
                Nivel de historial
              </h2>
              <span className="text-sm font-semibold tabular-nums text-brand dark:text-brand-light">
                k = {k}
              </span>
            </div>
            <p className="muted mt-1 text-xs">{tierText(k)}</p>
            <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
              {LEVELS.map((level, index) => (
                <div key={level} className="flex flex-1 items-center gap-1.5">
                  <span
                    className={cx(
                      'h-1.5 flex-1 rounded-full',
                      level <= currentLevel ? 'bg-brand dark:bg-brand-light' : 'bg-hairline dark:bg-hairline-dark',
                    )}
                  />
                  {index < LEVELS.length - 1 && <span className="h-1.5 w-1.5 rounded-full bg-hairline dark:bg-hairline-dark" />}
                </div>
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[10px] tabular-nums text-subtle dark:text-subtle-dark">
              {LEVELS.map((level) => (
                <span key={level} className={level === currentLevel ? 'font-bold text-brand dark:text-brand-light' : ''}>
                  {level === 20 ? '20+' : level}
                </span>
              ))}
            </div>
            {noHistory && (
              <p className="mt-4 rounded-lg border border-amber-600/25 bg-amber-600/10 px-3 py-2 text-xs leading-relaxed text-amber-900 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200">
                Sin historial: mostramos popularidad y, si indicas tu edad y sexo, el método
                demográfico. Añade películas para activar el resto de métodos.
              </p>
            )}
          </section>

          <section className="surface p-5" aria-labelledby="perfil-titulo">
            <div className="flex items-baseline justify-between gap-2">
              <h2 id="perfil-titulo" className="font-serif text-lg text-ink dark:text-parchment">
                Tu perfil demográfico
              </h2>
              <span className="text-[11px] text-subtle dark:text-subtle-dark">opcional</span>
            </div>
            <p className="muted mt-1 text-xs">
              Lo usan el método demográfico (k = 0 o k = 1) y el híbrido (k ≥ 1). No se guarda nada.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="profile-age" className="text-xs font-semibold text-ink dark:text-parchment">
                  Edad
                </label>
                <input
                  id="profile-age"
                  type="number"
                  min={1}
                  max={120}
                  value={age}
                  onChange={(event) => setAge(event.target.value)}
                  placeholder="25"
                  className="mt-1.5 w-full rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-sm text-ink placeholder:text-subtle/70 dark:border-hairline-dark dark:bg-black/20 dark:text-parchment dark:placeholder:text-subtle-dark/70"
                />
              </div>
              <div>
                <label htmlFor="profile-sex" className="text-xs font-semibold text-ink dark:text-parchment">
                  Sexo
                </label>
                <select
                  id="profile-sex"
                  value={sex}
                  onChange={(event) => setSex(event.target.value as 'M' | 'F' | '')}
                  className="mt-1.5 w-full rounded-lg border border-hairline bg-canvas px-3 py-2.5 text-sm text-ink dark:border-hairline-dark dark:bg-black/20 dark:text-parchment"
                >
                  <option value="">—</option>
                  <option value="M">Hombre</option>
                  <option value="F">Mujer</option>
                </select>
              </div>
            </div>
            <p className="muted mt-2 text-[11px]">
              El conjunto MovieLens 100K solo distingue dos sexos (M/F).
            </p>
          </section>

          <section className="surface p-5" aria-labelledby="historial-titulo">
            <h2 id="historial-titulo" className="font-serif text-lg text-ink dark:text-parchment">
              Tu historial
            </h2>
            {history.length === 0 ? (
              <p className="muted mt-2 text-sm">Todavía no has añadido ninguna película.</p>
            ) : (
              <ul className="mt-3 divide-y divide-hairline dark:divide-hairline-dark">
                {history.map((entry) => (
                  <li key={entry.movie.id} className="flex items-center gap-3 py-3 first:pt-0">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-ink dark:text-parchment">{entry.movie.title}</p>
                      <p className="muted text-[11px]">{entry.movie.year ?? 'Año desconocido'}</p>
                    </div>
                    <Stars
                      value={entry.rating}
                      onChange={(rating) => setRating(entry.movie.id, rating)}
                      label={`Puntuación de ${entry.movie.title}`}
                      size="sm"
                    />
                    <button
                      type="button"
                      aria-label={`Quitar ${entry.movie.title} del historial`}
                      onClick={() => removeMovie(entry.movie.id)}
                      className="rounded px-1 text-lg leading-none text-subtle hover:text-red-700 dark:text-subtle-dark dark:hover:text-red-300"
                    >
                      <span aria-hidden="true">×</span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <Button onClick={runRecommendation} disabled={loading} className="mt-5 w-full">
              {loading ? 'Calculando…' : 'Ver recomendaciones'}
            </Button>
          </section>
        </aside>

        <div aria-live="polite" aria-busy={loading}>
          {error && <div className="mb-4"><ErrorState message={error} onRetry={runRecommendation} /></div>}

          {loading && (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" aria-label="Cargando recomendaciones">
              {METHOD_ORDER.map((key) => (
                <div key={key} className="surface space-y-3 p-4">
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-3 w-full" />
                  {[0, 1, 2, 3].map((item) => (
                    <Skeleton key={item} className="h-14 w-full" />
                  ))}
                </div>
              ))}
            </div>
          )}

          {!loading && !result && !error && (
            <EmptyState
              title="Aún no hay recomendaciones"
              description="Añade películas al historial y pulsa «Ver recomendaciones». Los resultados aparecerán aquí."
            />
          )}

          {!loading && result && !hasAnyResult && (
            <EmptyState
              title="Pendiente de ejecutar el experimento"
              description="La API no devolvió recomendaciones para este historial."
              action={<Button variant="secondary" size="sm" onClick={runRecommendation}>Reintentar</Button>}
            />
          )}

          {!loading && result && hasAnyResult && (
            <>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-subtle dark:text-subtle-dark">
                  Historial enviado: <span className="font-semibold tabular-nums text-ink dark:text-parchment">{result.k}</span> películas
                </p>
                <Badge tone="accent">{visibleKeys.length} {visibleKeys.length === 1 ? 'método' : 'métodos'}</Badge>
              </div>

              {consensus.movies.length > 0 && (
                <section
                  aria-label="Consenso entre métodos"
                  className="mb-5 rounded-2xl border border-hairline bg-white/40 p-4 dark:border-hairline-dark dark:bg-white/[0.02]"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="font-serif text-base text-ink dark:text-parchment">Consenso entre métodos</h3>
                    <span className="text-[11px] text-subtle dark:text-subtle-dark">aparecen en al menos 2 listas</span>
                  </div>
                  <p className="muted mt-0.5 text-xs">
                    Si varios métodos coinciden en una película, la señal es más fiable que una sola lista.
                  </p>
                  <ul className="mt-3 flex gap-2 overflow-x-auto pb-1">
                    {consensus.movies.map((movie) => (
                      <li
                        key={movie.id}
                        className="flex shrink-0 items-center gap-2.5 rounded-xl border border-hairline bg-canvas/70 px-3 py-2 dark:border-hairline-dark dark:bg-black/20"
                      >
                        <div className="min-w-0">
                          <p className="max-w-44 truncate text-sm font-medium text-ink dark:text-parchment">{movie.title}</p>
                          <p className="text-[11px] tabular-nums text-subtle dark:text-subtle-dark">
                            {movie.year ?? 'Año desconocido'}
                          </p>
                        </div>
                        <Badge tone="accent">En {movie.count}</Badge>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <div className="mb-4 flex gap-1.5 overflow-x-auto pb-1 md:hidden" role="tablist" aria-label="Métodos de recomendación">
                {visibleKeys.map((key) => (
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

              <div className={cx('hidden gap-4 md:grid md:grid-cols-2', visibleKeys.length >= 5 ? 'xl:grid-cols-3' : 'xl:grid-cols-4')}>
                {visibleKeys.map((key) => {
                  const method = result.methods[key]
                  return method ? (
                    <MethodPanel
                      key={key}
                      methodKey={key}
                      method={method}
                      overlapIds={result.overlap_ids}
                      overlapCounts={consensus.counts}
                      underTheHood={underTheHood}
                    />
                  ) : null
                })}
              </div>

              <div className="md:hidden">
                {activeMethodData && (
                  <MethodPanel
                    methodKey={activeKey}
                    method={activeMethodData}
                    overlapIds={result.overlap_ids}
                    overlapCounts={consensus.counts}
                    underTheHood={underTheHood}
                    compact
                  />
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  )
}
