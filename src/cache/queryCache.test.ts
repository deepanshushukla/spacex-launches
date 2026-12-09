// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { createDeferred } from '../../test/deferred'
import { QueryCache } from './queryCache'

describe('QueryCache', () => {
  it('cache miss: peek returns undefined for an unknown key', () => {
    const cache = new QueryCache<string>()

    expect(cache.peek('a')).toBeUndefined()
  })

  it('cache miss: fetch calls the fetcher and stores the result', async () => {
    const cache = new QueryCache<string>()
    const fetcher = vi.fn(async () => 'fresh')

    await expect(cache.fetch('a', fetcher)).resolves.toBe('fresh')

    expect(fetcher).toHaveBeenCalledTimes(1)
    expect(cache.peek('a')).toBe('fresh')
  })

  it('cache hit: peek returns the stored value without calling anything', async () => {
    const cache = new QueryCache<string>()
    await cache.fetch('a', async () => 'stored')

    expect(cache.peek('a')).toBe('stored')
  })

  it('fresh network data replaces the cached value', async () => {
    const cache = new QueryCache<string>()
    await cache.fetch('a', async () => 'old')

    await cache.fetch('a', async () => 'new')

    expect(cache.peek('a')).toBe('new')
  })

  it('a failed fetch rejects but keeps the previously cached value', async () => {
    const cache = new QueryCache<string>()
    await cache.fetch('a', async () => 'cached')
    const failure = new Error('offline')

    await expect(cache.fetch('a', async () => Promise.reject(failure))).rejects.toBe(failure)

    expect(cache.peek('a')).toBe('cached')
  })

  it('a failed fetch on a miss stores nothing', async () => {
    const cache = new QueryCache<string>()

    await expect(cache.fetch('a', async () => Promise.reject(new Error('x')))).rejects.toThrow()

    expect(cache.peek('a')).toBeUndefined()
  })

  it('concurrent identical requests share one fetcher call and one result', async () => {
    const cache = new QueryCache<string>()
    const deferred = createDeferred<string>()
    const fetcher = vi.fn(() => deferred.promise)

    const first = cache.fetch('a', fetcher)
    const second = cache.fetch('a', fetcher)
    deferred.resolve('shared')

    await expect(Promise.all([first, second])).resolves.toEqual(['shared', 'shared'])
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('only dedupes while a request is in flight; a later fetch hits the network again', async () => {
    const cache = new QueryCache<string>()
    const fetcher = vi.fn(async () => 'value')

    await cache.fetch('a', fetcher)
    await cache.fetch('a', fetcher)

    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('a failed request is not stuck in flight; the next fetch retries', async () => {
    const cache = new QueryCache<string>()
    const fetcher = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error('503'))
      .mockResolvedValueOnce('recovered')

    await expect(cache.fetch('a', fetcher)).rejects.toThrow('503')
    await expect(cache.fetch('a', fetcher)).resolves.toBe('recovered')
    expect(fetcher).toHaveBeenCalledTimes(2)
  })

  it('keeps separate entries and requests for different keys', async () => {
    const cache = new QueryCache<string>()
    const fetchA = vi.fn(async () => 'A')
    const fetchB = vi.fn(async () => 'B')

    await Promise.all([cache.fetch('a', fetchA), cache.fetch('b', fetchB)])

    expect(fetchA).toHaveBeenCalledTimes(1)
    expect(fetchB).toHaveBeenCalledTimes(1)
    expect(cache.peek('a')).toBe('A')
    expect(cache.peek('b')).toBe('B')
  })

  it('a request still in flight during clear does not write into the cleared cache', async () => {
    const cache = new QueryCache<string>()
    const deferred = createDeferred<string>()
    const request = cache.fetch('a', () => deferred.promise)

    cache.clear()
    deferred.resolve('from before clear')
    await request

    expect(cache.peek('a')).toBeUndefined()
  })

  it('clear removes every entry', async () => {
    const cache = new QueryCache<string>()
    await cache.fetch('a', async () => 'A')

    cache.clear()

    expect(cache.peek('a')).toBeUndefined()
  })
})
