import { API_BASE_URL, MANUFACTURER, PAGE_SIZE } from '../config'
import { toLaunch, type Launch } from '../domain/launch'
import { ApiError } from './errors'
import { isLaunchPage } from './guards'
import { fetchJson } from './http'

// One API response: one page of launches plus the URL of the next page.
export interface LaunchPage {
  launches: Launch[]
  next: string | null // null when there are no more launches
}

// URL for the first page of a filter. Later pages use the API's `next` URL
// as-is (SPEC: never calculate offsets ourselves).
export function buildFirstPageUrl(rocketName: string | null): string {
  const url = new URL(`${API_BASE_URL}/launches/`)
  url.searchParams.set('limit', String(PAGE_SIZE))
  url.searchParams.set('rocket__configuration__manufacturer__name', MANUFACTURER)
  if (rocketName !== null) {
    url.searchParams.set('rocket__configuration__name', rocketName)
  }
  return url.toString()
}

export async function fetchLaunchPage(url: string, signal?: AbortSignal): Promise<LaunchPage> {
  const body = await fetchJson(url, signal)
  if (!isLaunchPage(body)) {
    throw new ApiError('invalid-response', 'The launches response has an unexpected shape.')
  }
  return { launches: body.results.map(toLaunch), next: body.next }
}
