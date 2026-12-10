// Shapes of the Launch Library 2 (v2.3.0) responses we read.
// Only the fields this app uses are declared. Nested fields are optional and
// nullable because the spec requires us to cope with them being missing.
// The runtime guard (guards.ts) checks the envelope and ids; toLaunch()
// re-checks every leaf value, so a wrong type never reaches the UI.

export interface ApiPaginated<T> {
  count: number
  next: string | null
  results: T[]
}

export interface ApiLaunch {
  id: string
  net?: string | null
  net_precision?: { name?: string | null } | null
  mission?: { name?: string | null; description?: string | null } | null
  rocket?: { configuration?: { name?: string | null } | null } | null
  image?: { thumbnail_url?: string | null } | null
}

// Only the name is used: it is both the dropdown label and the filter value.
export interface ApiLauncherConfig {
  name: string
}
