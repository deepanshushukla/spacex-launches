// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { fixtures } from '../../../test/fixtures'
import { jsonResponse, stubFetch } from '../../../test/mockFetch'
import { ApiError } from '../errors/errors'
import { buildRocketConfigsUrl, fetchSpaceXRocketNames } from './rockets'

function configPage(names: string[], next: string | null = null) {
  return {
    count: names.length,
    next,
    results: names.map((name, index) => ({ id: index + 1, name })),
  }
}

describe('buildRocketConfigsUrl', () => {
  it('requests SpaceX launcher configurations, up to 100 per page', () => {
    const url = new URL(buildRocketConfigsUrl())

    expect(url.origin + url.pathname).toBe('https://ll.test.invalid/2.3.0/launcher_configurations/')
    expect(url.searchParams.get('manufacturer__name')).toBe('SpaceX')
    expect(url.searchParams.get('limit')).toBe('100')
  })
})

describe('fetchSpaceXRocketNames', () => {
  it('returns each rocket name once, sorted alphabetically', async () => {
    const fetchMock = stubFetch().mockResolvedValue(jsonResponse(fixtures.launcherConfigurations))

    // The fixture has 13 configurations but only 6 names (5 are "Falcon 9", 4 are "Starship").
    await expect(fetchSpaceXRocketNames()).resolves.toEqual([
      'Falcon 1',
      'Falcon 9',
      'Falcon Heavy',
      'Starship',
      'Starship Prototype',
      'Super Heavy Prototype',
    ])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('follows the next URL until it is null and merges the names', async () => {
    const page2Url = 'https://ll.test.invalid/2.3.0/launcher_configurations/?limit=100&offset=100'
    const fetchMock = stubFetch()
      .mockResolvedValueOnce(jsonResponse(configPage(['Starship', 'Falcon 9'], page2Url)))
      .mockResolvedValueOnce(jsonResponse(configPage(['Falcon Heavy', 'Falcon 9'])))

    await expect(fetchSpaceXRocketNames()).resolves.toEqual(['Falcon 9', 'Falcon Heavy', 'Starship'])
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[1]?.[0]).toBe(page2Url)
  })

  it('stops if the API returns a next URL it has already visited', async () => {
    const fetchMock = stubFetch().mockImplementation(async () =>
      jsonResponse(configPage(['Falcon 9'], buildRocketConfigsUrl())),
    )

    await expect(fetchSpaceXRocketNames()).resolves.toEqual(['Falcon 9'])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('skips empty names', async () => {
    stubFetch().mockResolvedValue(jsonResponse(configPage(['Falcon 9', '', '   '])))

    await expect(fetchSpaceXRocketNames()).resolves.toEqual(['Falcon 9'])
  })

  it('passes the abort signal to every request', async () => {
    const fetchMock = stubFetch().mockResolvedValue(jsonResponse(configPage(['Falcon 9'])))
    const controller = new AbortController()

    await fetchSpaceXRocketNames(controller.signal)

    expect(fetchMock.mock.calls[0]?.[1]).toEqual({ signal: controller.signal })
  })

  it.each([
    ['results not an array', { count: 0, next: null, results: {} }],
    ['a configuration without a name', { count: 1, next: null, results: [{ id: 1 }] }],
  ])('throws an invalid-response ApiError for %s', async (_label, body) => {
    stubFetch().mockResolvedValue(jsonResponse(body))

    const error = await fetchSpaceXRocketNames().catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ kind: 'invalid-response' })
  })

  it('propagates HTTP 429 as a rate-limit ApiError', async () => {
    stubFetch().mockResolvedValue(jsonResponse({ detail: 'Throttled' }, 429))

    await expect(fetchSpaceXRocketNames()).rejects.toMatchObject({ kind: 'rate-limit' })
  })
})
