// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { createDeferred } from '../../../test/deferred'
import { buildFirstPageUrl } from '../../api/launches/launches'
import { cacheAndNetwork } from './cacheAndNetwork'
import { cacheKeyFromUrl } from '../cacheKey/cacheKey'
import { QueryCache } from '../queryCache/queryCache'

function callbacks() {
  return {
    onData: vi.fn<(data: string, source: 'cache' | 'network') => void>(),
    onError: vi.fn<(error: unknown) => void>(),
  }
}

describe('cacheAndNetwork', () => {
  it('cache miss: emits nothing until the network responds, then emits network data', async () => {
    const cache = new QueryCache<string>()
    const deferred = createDeferred<string>()
    const cb = callbacks()

    cacheAndNetwork(cache, 'k', () => deferred.promise, cb)
    expect(cb.onData).not.toHaveBeenCalled()

    deferred.resolve('fresh')
    await vi.waitFor(() => expect(cb.onData).toHaveBeenCalledExactlyOnceWith('fresh', 'network'))
    expect(cache.peek('k')).toBe('fresh')
  })

  it('cache hit: emits cached data synchronously, before the network responds', async () => {
    const cache = new QueryCache<string>()
    await cache.fetch('k', async () => 'cached')
    const deferred = createDeferred<string>()
    const cb = callbacks()

    cacheAndNetwork(cache, 'k', () => deferred.promise, cb)

    // No await between the call and this assertion: the cached value arrived synchronously.
    expect(cb.onData).toHaveBeenCalledExactlyOnceWith('cached', 'cache')
    deferred.resolve('ignored-for-now')
  })

  it('always makes a network request, even on a cache hit', async () => {
    const cache = new QueryCache<string>()
    await cache.fetch('k', async () => 'cached')
    const fetcher = vi.fn(async () => 'fresh')

    cacheAndNetwork(cache, 'k', fetcher, callbacks())

    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('fresh network data updates the cache and is emitted after the cached data', async () => {
    const cache = new QueryCache<string>()
    await cache.fetch('k', async () => 'cached')
    const cb = callbacks()

    cacheAndNetwork(cache, 'k', async () => 'fresh', cb)

    await vi.waitFor(() => expect(cb.onData).toHaveBeenCalledTimes(2))
    expect(cb.onData.mock.calls).toEqual([
      ['cached', 'cache'],
      ['fresh', 'network'],
    ])
    expect(cache.peek('k')).toBe('fresh')
  })

  it('a failed refresh reports the error and keeps the cached data', async () => {
    const cache = new QueryCache<string>()
    await cache.fetch('k', async () => 'cached')
    const failure = new Error('HTTP 503')
    const cb = callbacks()

    cacheAndNetwork(cache, 'k', async () => Promise.reject(failure), cb)

    await vi.waitFor(() => expect(cb.onError).toHaveBeenCalledExactlyOnceWith(failure))
    expect(cb.onData).toHaveBeenCalledExactlyOnceWith('cached', 'cache')
    expect(cache.peek('k')).toBe('cached')
  })

  it('stops calling back after unsubscribe, but still fills the cache', async () => {
    const cache = new QueryCache<string>()
    const deferred = createDeferred<string>()
    const cb = callbacks()

    const unsubscribe = cacheAndNetwork(cache, 'k', () => deferred.promise, cb)
    unsubscribe()
    deferred.resolve('late')

    await vi.waitFor(() => expect(cache.peek('k')).toBe('late'))
    expect(cb.onData).not.toHaveBeenCalled()
    expect(cb.onError).not.toHaveBeenCalled()
  })

  it('does not report errors after unsubscribe', async () => {
    const cache = new QueryCache<string>()
    const deferred = createDeferred<string>()
    const cb = callbacks()

    const unsubscribe = cacheAndNetwork(cache, 'k', () => deferred.promise, cb)
    unsubscribe()
    deferred.reject(new Error('late failure'))

    // Let the rejection settle, then make sure nothing was reported.
    await deferred.promise.catch(() => undefined)
    await Promise.resolve()
    expect(cb.onError).not.toHaveBeenCalled()
  })

  it('dedupes concurrent identical requests: one network call, every subscriber gets the result', async () => {
    const cache = new QueryCache<string>()
    const deferred = createDeferred<string>()
    const fetcher = vi.fn(() => deferred.promise)
    const first = callbacks()
    const second = callbacks()

    cacheAndNetwork(cache, 'k', fetcher, first)
    cacheAndNetwork(cache, 'k', fetcher, second)
    deferred.resolve('shared')

    await vi.waitFor(() => {
      expect(first.onData).toHaveBeenCalledWith('shared', 'network')
      expect(second.onData).toHaveBeenCalledWith('shared', 'network')
    })
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('different rocket filters create different cache entries', async () => {
    const cache = new QueryCache<string>()
    const falcon9 = cacheKeyFromUrl(buildFirstPageUrl('Falcon 9'))
    const starship = cacheKeyFromUrl(buildFirstPageUrl('Starship'))

    cacheAndNetwork(cache, falcon9, async () => 'falcon-9 launches', callbacks())
    cacheAndNetwork(cache, starship, async () => 'starship launches', callbacks())

    await vi.waitFor(() => expect(cache.peek(starship)).toBe('starship launches'))
    expect(cache.peek(falcon9)).toBe('falcon-9 launches')
  })

  it('different pagination URLs create different cache entries', async () => {
    const cache = new QueryCache<string>()
    const batch1 = cacheKeyFromUrl(buildFirstPageUrl(null))
    const batch2 = cacheKeyFromUrl(`${buildFirstPageUrl(null)}&offset=30`)

    cacheAndNetwork(cache, batch1, async () => 'batch 1', callbacks())
    cacheAndNetwork(cache, batch2, async () => 'batch 2', callbacks())

    await vi.waitFor(() => expect(cache.peek(batch2)).toBe('batch 2'))
    expect(cache.peek(batch1)).toBe('batch 1')
  })
})
