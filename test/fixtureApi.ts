import { fixtures } from './fixtures'
import { jsonResponse } from './mockFetch'

// A fake Launch Library API backed by the fixtures. Matches on path and query
// parameters only (fixture `next` URLs use the lldev host, tests use .invalid).
export function fixtureApi(url: URL): Response {
  if (url.pathname.endsWith('/launcher_configurations/')) {
    return jsonResponse(fixtures.launcherConfigurations)
  }
  if (url.pathname.endsWith('/launches/')) {
    const rocket = url.searchParams.get('rocket__configuration__name')
    const offset = url.searchParams.get('offset')
    if (rocket === null && offset === null) return jsonResponse(fixtures.spacexP1)
    if (rocket === null && offset === '30') return jsonResponse(fixtures.spacexP2)
    if (rocket === 'Falcon Heavy') return jsonResponse(fixtures.falconHeavy)
    if (rocket === 'Starship') return jsonResponse(fixtures.starship)
    if (rocket === 'Falcon 1') return jsonResponse(fixtures.empty)
  }
  return jsonResponse({ detail: `No fixture for ${url.href}` }, 404)
}

// The URL string a fetch mock was called with.
export function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  return input instanceof URL ? input.href : input.url
}
