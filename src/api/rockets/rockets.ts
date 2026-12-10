import { API_BASE_URL, MANUFACTURER } from '../../config'
import { ApiError } from '../errors/errors'
import { isLauncherConfigPage } from '../guards/guards'
import { fetchJson } from '../http/http'

// 100 is the API's maximum page size; SpaceX has 13 configurations, so this is one request.
const CONFIGS_PAGE_SIZE = 100

export function buildRocketConfigsUrl(): string {
  const url = new URL(`${API_BASE_URL}/launcher_configurations/`)
  url.searchParams.set('limit', String(CONFIGS_PAGE_SIZE))
  url.searchParams.set('manufacturer__name', MANUFACTURER)
  return url.toString()
}

// Returns the distinct SpaceX rocket names for the filter dropdown, sorted A–Z.
// Several configurations share a name (e.g. five "Falcon 9" variants). The
// launch filter matches by name, so one option per name covers all of them.
export async function fetchSpaceXRocketNames(signal?: AbortSignal): Promise<string[]> {
  const names = new Set<string>()
  const visited = new Set<string>()
  let url: string | null = buildRocketConfigsUrl()

  // Follow `next` until the last page. `visited` stops a loop if the API ever
  // returns a URL we've already requested.
  while (url !== null && !visited.has(url)) {
    visited.add(url)
    const body = await fetchJson(url, signal)
    if (!isLauncherConfigPage(body)) {
      throw new ApiError('invalid-response', 'The rocket configurations response has an unexpected shape.')
    }
    for (const config of body.results) {
      const name = config.name.trim()
      if (name !== '') names.add(name)
    }
    url = body.next
  }

  return [...names].sort((a, b) => a.localeCompare(b))
}
