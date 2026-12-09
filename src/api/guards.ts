import type { ApiLaunch, ApiPaginated } from './types'

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isApiLaunch(value: unknown): value is ApiLaunch {
  // Only the id is required: we use it as the record key. Nested fields may be
  // missing or malformed; toLaunch() turns those into nulls.
  return isObject(value) && typeof value.id === 'string'
}

export function isLaunchPage(value: unknown): value is ApiPaginated<ApiLaunch> {
  return (
    isObject(value) &&
    typeof value.count === 'number' &&
    (typeof value.next === 'string' || value.next === null) &&
    Array.isArray(value.results) &&
    value.results.every(isApiLaunch)
  )
}
