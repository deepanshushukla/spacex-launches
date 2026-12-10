import type { ApiLaunch, ApiLauncherConfig, ApiPaginated } from '../types/types'

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isApiLaunch(value: unknown): value is ApiLaunch {
  // Only the id is required: we use it as the record key. Nested fields may be
  // missing or malformed; toLaunch() turns those into nulls.
  return isObject(value) && typeof value.id === 'string'
}

function isApiLauncherConfig(value: unknown): value is ApiLauncherConfig {
  return isObject(value) && typeof value.name === 'string'
}

// Checks the paginated envelope shared by every list endpoint, plus each item.
function isPage<T>(value: unknown, isItem: (item: unknown) => item is T): value is ApiPaginated<T> {
  return (
    isObject(value) &&
    typeof value.count === 'number' &&
    (typeof value.next === 'string' || value.next === null) &&
    Array.isArray(value.results) &&
    value.results.every(isItem)
  )
}

export function isLaunchPage(value: unknown): value is ApiPaginated<ApiLaunch> {
  return isPage(value, isApiLaunch)
}

export function isLauncherConfigPage(value: unknown): value is ApiPaginated<ApiLauncherConfig> {
  return isPage(value, isApiLauncherConfig)
}
