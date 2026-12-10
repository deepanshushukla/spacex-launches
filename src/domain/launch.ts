import type { ApiLaunch } from '../api/types/types'

// What the UI renders. Every optional value is `string | null`, so components
// only ever check for null and never dig through nested API objects.
export interface Launch {
  id: string
  missionName: string | null
  rocketName: string | null
  net: string | null // ISO 8601 date-time, guaranteed parseable when not null
  netPrecision: string | null // e.g. "Second", "Day", "Month"
  details: string | null
  thumbnailUrl: string | null
}

const OPTIONAL_TEXT_FIELDS = ['missionName', 'rocketName', 'net', 'netPrecision', 'details', 'thumbnailUrl'] as const

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

// True when `value` has exactly the Launch shape. Used for data read back from
// storage (SPEC amendment A4), which may come from an older version of the app.
export function isLaunch(value: unknown): value is Launch {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    OPTIONAL_TEXT_FIELDS.every((field) => field in value && (value[field] === null || typeof value[field] === 'string'))
  )
}

// Accepts `unknown` on purpose: the API types are a promise, not a guarantee.
function textOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed === '' ? null : trimmed
}

function dateOrNull(value: unknown): string | null {
  const text = textOrNull(value)
  return text !== null && !Number.isNaN(Date.parse(text)) ? text : null
}

export function toLaunch(api: ApiLaunch): Launch {
  return {
    id: api.id,
    missionName: textOrNull(api.mission?.name),
    rocketName: textOrNull(api.rocket?.configuration?.name),
    net: dateOrNull(api.net),
    netPrecision: textOrNull(api.net_precision?.name),
    details: textOrNull(api.mission?.description),
    thumbnailUrl: textOrNull(api.image?.thumbnail_url),
  }
}
