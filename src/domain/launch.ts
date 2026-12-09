import type { ApiLaunch } from '../api/types'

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
