// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { fixtures, SPACEX_P1_NEXT } from '../../test/fixtures'
import { jsonResponse, stubFetch } from '../../test/mockFetch'
import { ApiError } from './errors'
import { buildFirstBatchUrl, fetchLaunchBatch } from './launches'

describe('buildFirstBatchUrl', () => {
  it('requests 30 SpaceX launches from the configured base URL for All Rockets', () => {
    const url = new URL(buildFirstBatchUrl(null))

    // .env.test points at an unresolvable host, so a missed mock can never reach the real API.
    expect(url.origin + url.pathname).toBe('https://ll.test.invalid/2.3.0/launches/')
    expect(url.searchParams.get('limit')).toBe('30')
    expect(url.searchParams.get('rocket__configuration__manufacturer__name')).toBe('SpaceX')
    expect(url.searchParams.has('rocket__configuration__name')).toBe(false)
  })

  it('adds the rocket configuration name when a rocket is selected', () => {
    const url = new URL(buildFirstBatchUrl('Falcon Heavy'))

    expect(url.searchParams.get('rocket__configuration__name')).toBe('Falcon Heavy')
    expect(url.searchParams.get('rocket__configuration__manufacturer__name')).toBe('SpaceX')
  })

  it('encodes rocket names containing URL special characters', () => {
    const name = 'Falcon 9 / Block 5 & More?'
    const url = buildFirstBatchUrl(name)

    expect(url).not.toContain('& More')
    expect(new URL(url).searchParams.get('rocket__configuration__name')).toBe(name)
  })
})

describe('fetchLaunchBatch', () => {
  it('maps a successful response to launches plus the next URL', async () => {
    stubFetch().mockResolvedValue(jsonResponse(fixtures.spacexP1))

    const batch = await fetchLaunchBatch(buildFirstBatchUrl(null))

    expect(batch.launches).toHaveLength(30)
    expect(batch.next).toBe(SPACEX_P1_NEXT)
    expect(batch.launches[0]).toEqual({
      id: 'c203e807-0955-4e32-abfe-d5c71cdf5c31',
      missionName: 'NROL-77',
      rocketName: 'Falcon 9',
      net: '2025-12-09T19:16:25Z',
      netPrecision: 'Second',
      details: 'Classified payload for the US National Reconnaissance Office.',
      thumbnailUrl:
        'https://thespacedevs-dev.nyc3.digitaloceanspaces.com/media/images/falcon_9_on_slc_image_thumbnail_20251209085835.jpeg',
    })
  })

  it("requests the API's next URL verbatim instead of rebuilding it", async () => {
    const fetchMock = stubFetch().mockResolvedValue(jsonResponse(fixtures.spacexP2))

    await fetchLaunchBatch(SPACEX_P1_NEXT)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0]?.[0]).toBe(SPACEX_P1_NEXT)
  })

  it('returns null next on the last batch', async () => {
    stubFetch().mockResolvedValue(jsonResponse(fixtures.falconHeavy))

    const batch = await fetchLaunchBatch(buildFirstBatchUrl('Falcon Heavy'))

    expect(batch.launches).toHaveLength(7)
    expect(batch.next).toBeNull()
  })

  it('returns an empty list for empty results', async () => {
    stubFetch().mockResolvedValue(jsonResponse(fixtures.empty))

    await expect(fetchLaunchBatch(buildFirstBatchUrl('Falcon 1'))).resolves.toEqual({
      launches: [],
      next: null,
    })
  })

  it('maps missing nested properties to nulls instead of throwing', async () => {
    stubFetch().mockResolvedValue(jsonResponse(fixtures.missingFields))

    const { launches } = await fetchLaunchBatch(buildFirstBatchUrl(null))

    expect(launches[0]).toMatchObject({ missionName: null, details: null, rocketName: 'Falcon 9' })
    expect(launches[1]).toMatchObject({ rocketName: null, thumbnailUrl: null })
    expect(launches[2]).toMatchObject({ details: null, net: null, missionName: expect.any(String) })
  })

  it.each([
    ['null body', null],
    ['an array', []],
    ['missing results', { count: 0, next: null }],
    ['results not an array', { count: 0, next: null, results: {} }],
    ['next of the wrong type', { count: 0, next: 5, results: [] }],
    ['a launch without an id', { count: 1, next: null, results: [{ name: 'x' }] }],
  ])('throws an invalid-response ApiError for %s', async (_label, body) => {
    stubFetch().mockResolvedValue(jsonResponse(body))

    const error = await fetchLaunchBatch(buildFirstBatchUrl(null)).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ kind: 'invalid-response' })
  })

  it('propagates HTTP 429 as a rate-limit ApiError', async () => {
    stubFetch().mockResolvedValue(jsonResponse({ detail: 'Throttled' }, 429))

    await expect(fetchLaunchBatch(buildFirstBatchUrl(null))).rejects.toMatchObject({
      kind: 'rate-limit',
    })
  })

  it('propagates a network failure as a network ApiError', async () => {
    stubFetch().mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(fetchLaunchBatch(buildFirstBatchUrl(null))).rejects.toMatchObject({
      kind: 'network',
    })
  })
})
