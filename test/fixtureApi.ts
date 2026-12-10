import { fixtures } from './fixtures'
import { jsonResponse } from './mockFetch'

// A fake Launch Library API backed by the fixtures. Like the real API it honours
// `limit` and `offset` and returns a `next` URL until the data runs out, so the
// app pages through it exactly as it would through the real thing.
// Matches on path and query only: the app uses the .invalid test host, while
// `next` URLs use the lldev host, as in the captured responses.

function resultsOf(response: unknown): unknown[] {
  if (typeof response === 'object' && response !== null && 'results' in response && Array.isArray(response.results)) {
    return response.results
  }
  throw new Error('fixture has no results array')
}

// All Rockets: the two captured 30-launch responses back to back (60 launches, 20 pages of 3).
const ALL_ROCKETS = [...resultsOf(fixtures.spacexP1), ...resultsOf(fixtures.spacexP2)]
const BY_ROCKET: Record<string, unknown[]> = {
  'Falcon Heavy': resultsOf(fixtures.falconHeavy), // 7 launches: pages of 3, 3, 1
  Starship: resultsOf(fixtures.starship), // 7 launches
  'Falcon 1': resultsOf(fixtures.empty), // none
}

// The `next` URL the fake API returns for a given offset, written the way the
// real API writes it (parameter order, + for spaces, lldev host).
export function nextPageUrl(offset: number, rocket: string | null = null): string {
  const url = new URL('https://lldev.thespacedevs.com/2.3.0/launches/')
  url.searchParams.set('limit', '3')
  url.searchParams.set('offset', String(offset))
  url.searchParams.set('rocket__configuration__manufacturer__name', 'SpaceX')
  if (rocket !== null) url.searchParams.set('rocket__configuration__name', rocket)
  return url.toString()
}

// The launches the fake API holds for a request URL, or undefined for an unknown rocket.
export function launchesFor(url: URL): unknown[] | undefined {
  const rocket = url.searchParams.get('rocket__configuration__name')
  return rocket === null ? ALL_ROCKETS : BY_ROCKET[rocket]
}

// One page of `launches` for the request URL, as the API would return it.
export function pageResponse(url: URL, launches: unknown[]): Response {
  const limit = Number(url.searchParams.get('limit') ?? '10')
  const offset = Number(url.searchParams.get('offset') ?? '0')
  const end = offset + limit
  const next = end < launches.length ? nextPageUrl(end, url.searchParams.get('rocket__configuration__name')) : null
  return jsonResponse({ count: launches.length, next, previous: null, results: launches.slice(offset, end) })
}

export function fixtureApi(url: URL): Response {
  if (url.pathname.endsWith('/launcher_configurations/')) {
    return jsonResponse(fixtures.launcherConfigurations)
  }
  if (url.pathname.endsWith('/launches/')) {
    const launches = launchesFor(url)
    if (launches) return pageResponse(url, launches)
  }
  return jsonResponse({ detail: `No fixture for ${url.href}` }, 404)
}

// The URL string a fetch mock was called with.
export function requestUrl(input: RequestInfo | URL): string {
  if (typeof input === 'string') return input
  return input instanceof URL ? input.href : input.url
}
