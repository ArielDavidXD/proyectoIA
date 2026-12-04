import type {
  ConfigResponse,
  HealthResponse,
  MovieSearchResponse,
  RecommendResponse,
  ResultsResponse,
  RatedMovie,
  SimulationResponse,
  TestUsersResponse,
  UserProfile,
} from './types'

export class ApiError extends Error {
  readonly status: number | null

  constructor(message: string, status: number | null = null) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function messageFromPayload(payload: unknown, status: number): string {
  if (payload && typeof payload === 'object' && 'detail' in payload) {
    const detail = (payload as { detail?: unknown }).detail
    if (typeof detail === 'string' && detail.trim()) return detail
    if (Array.isArray(detail)) {
      const parts = detail
        .map((entry: unknown) => {
          if (entry && typeof entry === 'object' && 'msg' in entry) {
            const msg = (entry as { msg?: unknown }).msg
            if (typeof msg === 'string') return msg
          }
          return typeof entry === 'string' ? entry : ''
        })
        .filter(Boolean)
      if (parts.length) return parts.join(' · ')
    }
  }
  return `La API respondió con el estado ${status}.`
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, init)
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(
      'No se pudo conectar con el backend. Comprueba que FastAPI esté en marcha.',
    )
  }

  if (!response.ok) {
    const payload: unknown = await response.json().catch(() => null)
    throw new ApiError(messageFromPayload(payload, response.status), response.status)
  }

  return (await response.json()) as T
}

const jsonPost = (body: unknown, signal?: AbortSignal): RequestInit => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
  signal,
})

export function getHealth(signal?: AbortSignal): Promise<HealthResponse> {
  return request<HealthResponse>('/api/health', { signal })
}

export function getConfig(signal?: AbortSignal): Promise<ConfigResponse> {
  return request<ConfigResponse>('/api/config', { signal })
}

export function searchMovies(query: string, signal?: AbortSignal): Promise<MovieSearchResponse> {
  const params = new URLSearchParams({ q: query, limit: '8' })
  return request<MovieSearchResponse>(`/api/movies?${params.toString()}`, { signal })
}

export function postRecommend(
  history: RatedMovie[],
  n?: number,
  profile?: UserProfile,
  signal?: AbortSignal,
): Promise<RecommendResponse> {
  return request<RecommendResponse>(
    '/api/recommend',
    jsonPost(
      {
        history,
        ...(n === undefined ? {} : { n }),
        ...(profile === undefined ? {} : { profile }),
      },
      signal,
    ),
  )
}

export function getTestUsers(signal?: AbortSignal): Promise<TestUsersResponse> {
  return request<TestUsersResponse>('/api/test-users', { signal })
}

export function postSimulate(
  payload: { user_id: number; k: number; seed: number },
  signal?: AbortSignal,
): Promise<SimulationResponse> {
  return request<SimulationResponse>('/api/simulate', jsonPost(payload, signal))
}

export function getResults(signal?: AbortSignal): Promise<ResultsResponse> {
  return request<ResultsResponse>('/api/results', { signal })
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return 'Ha ocurrido un error inesperado.'
}
