/** Tipos del contrato de la API FastAPI. No se calcula ninguna métrica aquí. */

export type MethodKey = 'popularidad' | 'contenido' | 'knn' | 'svd' | 'hibrido' | 'demografico'

export interface UserProfile {
  age: number
  sex: 'M' | 'F'
}

export interface HealthResponse {
  status: string
  data_loaded: boolean
  results_available: boolean
  version: string
}

export interface ConfigResponse {
  k_values: number[]
  seeds: number[]
  default_seed: number
  n_recommendations: number
  methods: string[]
}

export interface Movie {
  id: number
  title: string
  year: number | null
  genres: string[]
}

export interface MovieSearchResponse {
  items: Movie[]
}

export interface RatedMovie {
  movie_id: number
  rating: number
}

/** `debug` es el único campo opaco: el backend decide su forma. */
export type DebugValue = unknown

export interface ScoredMovie extends Movie {
  score: number
  why: string
  overlap: boolean
  debug?: DebugValue
}

export interface MethodResult {
  name: string
  color: string
  elapsed_ms: number
  items: ScoredMovie[]
  available: boolean
  reason: string | null
}

export interface RecommendResponse {
  k: number
  overlap_ids: number[]
  methods: Record<string, MethodResult>
}

export interface TestUser {
  user_id: number
  n_ratings: number
  eligible: boolean
}

export interface TestUsersResponse {
  items: TestUser[]
  total: number
}

export interface RevealedRating {
  id: number
  title: string
  rating: number
}

export interface HiddenRating extends RevealedRating {
  relevant: boolean
}

export interface SimulatedScoredMovie extends ScoredMovie {
  hit: boolean
}

export interface SimulationMethod extends MethodResult {
  items: SimulatedScoredMovie[]
  metrics: {
    ndcg10: number
    recall10: number
  }
}

export interface SimulationResponse {
  user_id: number
  k: number
  seed: number
  revealed: RevealedRating[]
  hidden: HiddenRating[]
  methods: Record<string, SimulationMethod>
}

export interface MetricStat {
  mean: number
  std: number
  n: number
}

export interface WilcoxonEntry {
  method_a: string
  method_b: string
  p_value: number
  alpha: number
  n: number
}

export type HypothesisStatus = 'Pendiente' | 'Confirmada' | 'Rechazada'

export interface Hypothesis {
  status: HypothesisStatus
  detail: string
}

export interface ResultMethod {
  key: string
  name: string
  color: string
}

export interface ResultsResponse {
  available: boolean
  generated_at: string | null
  seeds: number[]
  k_values: number[]
  methods: ResultMethod[]
  ndcg: Record<string, Record<string, MetricStat>>
  recall: Record<string, Record<string, MetricStat>>
  wilcoxon: Record<string, WilcoxonEntry>
  hypotheses: Record<string, Hypothesis>
  fallback_rate: number | null
}
