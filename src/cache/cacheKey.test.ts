// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { buildFirstBatchUrl } from '../api/launches'
import { cacheKeyFromUrl } from './cacheKey'

const BASE = 'https://ll.test.invalid/2.3.0/launches/'

describe('cacheKeyFromUrl', () => {
  it('gives the same key regardless of query parameter order', () => {
    expect(cacheKeyFromUrl(`${BASE}?limit=30&offset=30`)).toBe(
      cacheKeyFromUrl(`${BASE}?offset=30&limit=30`),
    )
  })

  it('gives the same key for %20 and + encodings of a space', () => {
    expect(cacheKeyFromUrl(`${BASE}?rocket__configuration__name=Falcon%20Heavy`)).toBe(
      cacheKeyFromUrl(`${BASE}?rocket__configuration__name=Falcon+Heavy`),
    )
  })

  it('matches the URL we build to the same request written the way the API writes it', () => {
    // The API's `next` URLs reorder the params and use + for spaces.
    const apiStyle = `${BASE}?limit=30&rocket__configuration__manufacturer__name=SpaceX&rocket__configuration__name=Falcon+Heavy`

    expect(cacheKeyFromUrl(buildFirstBatchUrl('Falcon Heavy'))).toBe(cacheKeyFromUrl(apiStyle))
  })

  it('gives different keys for different rocket filters', () => {
    expect(cacheKeyFromUrl(buildFirstBatchUrl('Falcon 9'))).not.toBe(
      cacheKeyFromUrl(buildFirstBatchUrl('Starship')),
    )
    expect(cacheKeyFromUrl(buildFirstBatchUrl(null))).not.toBe(
      cacheKeyFromUrl(buildFirstBatchUrl('Starship')),
    )
  })

  it('gives different keys for different pagination URLs', () => {
    expect(cacheKeyFromUrl(`${BASE}?limit=30&offset=30`)).not.toBe(
      cacheKeyFromUrl(`${BASE}?limit=30&offset=60`),
    )
  })
})
