import type { CSSProperties } from 'react'
import type { MethodKey } from './types'

/**
 * Única fuente de verdad de los colores de método en el frontend.
 * El backend debe usar estos mismos valores hexadecimales en `/api/*`.
 */
export interface MethodMeta {
  key: MethodKey
  label: string
  short: string
  color: string
  darkColor: string
  description: string
}

export const METHOD_META: Record<MethodKey, MethodMeta> = {
  popularidad: {
    key: 'popularidad',
    label: 'Popularidad',
    short: 'Pop',
    color: '#8A6D3B',
    darkColor: '#D8B77B',
    description: 'Lo que más gusta a la comunidad, sin mirar tu historial.',
  },
  contenido: {
    key: 'contenido',
    label: 'Contenido supervisado',
    short: 'Contenido',
    color: '#0F6E63',
    darkColor: '#4FB3A6',
    description: 'Aprende qué características de las películas prefieres.',
  },
  knn: {
    key: 'knn',
    label: 'k-NN item-item',
    short: 'k-NN',
    color: '#B25F3C',
    darkColor: '#E09270',
    description: 'Busca películas parecidas a las que ya puntuaste.',
  },
  svd: {
    key: 'svd',
    label: 'SVD',
    short: 'SVD',
    color: '#4C5A8A',
    darkColor: '#9AA9D6',
    description: 'Descubre factores latentes que explican tus gustos.',
  },
  hibrido: {
    key: 'hibrido',
    label: 'Híbrido',
    short: 'Híbr',
    color: '#0E7C86',
    darkColor: '#5CC7CF',
    description: 'Mezcla SVD y demográfico con un peso α ajustado en validación.',
  },
  demografico: {
    key: 'demografico',
    label: 'Demográfico',
    short: 'Demo',
    color: '#8E3B6F',
    darkColor: '#D18BB5',
    description: 'Sin notas: usa tu edad y sexo para recomendar lo que valora gente como tú.',
  },
}

export const METHOD_ORDER: MethodKey[] = ['popularidad', 'contenido', 'knn', 'svd', 'hibrido', 'demografico']

export const DEFAULT_K_VALUES = [1, 5, 10, 20]

export function isMethodKey(value: string): value is MethodKey {
  return value === 'popularidad' || value === 'contenido' || value === 'knn' || value === 'svd'
    || value === 'hibrido' || value === 'demografico'
}

export function methodMeta(key: string): MethodMeta {
  if (isMethodKey(key)) return METHOD_META[key]
  return {
    key: 'popularidad',
    label: key,
    short: key.slice(0, 8),
    color: '#8A6D3B',
    darkColor: '#D8B77B',
    description: 'Método informado por la API.',
  }
}

export function methodColor(key: string, dark: boolean): string {
  const meta = methodMeta(key)
  return dark ? meta.darkColor : meta.color
}

/** Variables CSS inyectadas en el contenedor raíz para bordes y puntos de método. */
export function methodCssVariables(dark: boolean): CSSProperties {
  const variables: Record<string, string> = {}
  for (const key of METHOD_ORDER) {
    variables[`--method-${key}`] = dark ? METHOD_META[key].darkColor : METHOD_META[key].color
  }
  return variables as CSSProperties
}
