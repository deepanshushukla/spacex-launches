// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { jsonResponse, stubFetch, textResponse } from '../../../test/mockFetch'
import { ApiError } from '../errors/errors'
import { fetchJson } from './http'

const URL = 'https://ll.test.invalid/2.3.0/launches/'

describe('fetchJson', () => {
  it('returns the parsed JSON body on success', async () => {
    stubFetch().mockResolvedValue(jsonResponse({ hello: 'world' }))

    await expect(fetchJson(URL)).resolves.toEqual({ hello: 'world' })
  })

  it('requests the URL it was given and passes the abort signal through', async () => {
    const fetchMock = stubFetch().mockResolvedValue(jsonResponse({}))
    const controller = new AbortController()

    await fetchJson(URL, controller.signal)

    expect(fetchMock).toHaveBeenCalledWith(URL, { signal: controller.signal })
  })

  it('throws a network ApiError when fetch itself fails', async () => {
    stubFetch().mockRejectedValue(new TypeError('Failed to fetch'))

    const error = await fetchJson(URL).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ kind: 'network', status: null })
  })

  it('throws a rate-limit ApiError on HTTP 429', async () => {
    stubFetch().mockResolvedValue(jsonResponse({ detail: 'Throttled' }, 429))

    await expect(fetchJson(URL)).rejects.toMatchObject({ kind: 'rate-limit', status: 429 })
  })

  it.each([500, 502, 503])('throws a server ApiError on HTTP %i', async (status) => {
    stubFetch().mockResolvedValue(textResponse('oops', status))

    await expect(fetchJson(URL)).rejects.toMatchObject({ kind: 'server', status })
  })

  it('throws an http ApiError on other non-2xx statuses', async () => {
    stubFetch().mockResolvedValue(jsonResponse({ detail: 'Not found' }, 404))

    await expect(fetchJson(URL)).rejects.toMatchObject({ kind: 'http', status: 404 })
  })

  it('throws an invalid-response ApiError when the body is not JSON', async () => {
    stubFetch().mockResolvedValue(textResponse('<html>maintenance</html>'))

    await expect(fetchJson(URL)).rejects.toMatchObject({ kind: 'invalid-response' })
  })

  it('rethrows an abort unchanged, so callers can tell cancellation from failure', async () => {
    stubFetch().mockRejectedValue(new DOMException('Aborted', 'AbortError'))

    const error = await fetchJson(URL).catch((e: unknown) => e)

    expect(error).not.toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ name: 'AbortError' })
  })
})
