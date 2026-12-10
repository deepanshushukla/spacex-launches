// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { createDeferred } from '../../../test/deferred'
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

// ---------- Optional persistence (SPEC amendment A4) ----------

// A Web Storage stand-in; `failing` makes every call throw, like a full or blocked localStorage.
function fakeStorage(failing = false) {
  const data = new Map<string, string>()
  const guard = () => {
    if (failing) throw new Error('QuotaExceededError')
  }
  return {
    data,
    getItem: (key: string) => {
      guard()
      return data.get(key) ?? null
    },
    setItem: (key: string, value: string) => {
      guard()
      data.set(key, value)
    },
    removeItem: (key: string) => {
      guard()
      data.delete(key)
    },
  }
}

const isString = (value: unknown): value is string => typeof value === 'string'
const STORAGE_KEY = 'test-cache'

describe('QueryCache with persistence', () => {
  it('saves successful results to storage', async () => {
    const storage = fakeStorage()
    const cache = new QueryCache<string>({ storageKey: STORAGE_KEY, isValid: isString, storage })

    await cache.fetch('a', async () => 'A')

    expect(JSON.parse(storage.data.get(STORAGE_KEY) ?? '{}')).toEqual({ a: 'A' })
  })

  it('a new cache instance (e.g. after a page reload) starts with the saved entries', async () => {
    const storage = fakeStorage()
    const before = new QueryCache<string>({ storageKey: STORAGE_KEY, isValid: isString, storage })
    await before.fetch('a', async () => 'A')
    await before.fetch('b', async () => 'B')

    const after = new QueryCache<string>({ storageKey: STORAGE_KEY, isValid: isString, storage })

    expect(after.peek('a')).toBe('A')
    expect(after.peek('b')).toBe('B')
  })

  it('a failed fetch leaves the saved value untouched', async () => {
    const storage = fakeStorage()
    const cache = new QueryCache<string>({ storageKey: STORAGE_KEY, isValid: isString, storage })
    await cache.fetch('a', async () => 'A')

    await expect(cache.fetch('a', async () => Promise.reject(new Error('503')))).rejects.toThrow()

    expect(JSON.parse(storage.data.get(STORAGE_KEY) ?? '{}')).toEqual({ a: 'A' })
  })

  it('skips saved entries that fail validation and keeps the valid ones', () => {
    const storage = fakeStorage()
    storage.data.set(STORAGE_KEY, JSON.stringify({ good: 'A', bad: 42 }))

    const cache = new QueryCache<string>({ storageKey: STORAGE_KEY, isValid: isString, storage })

    expect(cache.peek('good')).toBe('A')
    expect(cache.peek('bad')).toBeUndefined()
  })

  it.each([
    ['not JSON', '{oops'],
    ['not an object', '[1,2,3]'],
  ])('starts empty when the saved data is %s', (_label, saved) => {
    const storage = fakeStorage()
    storage.data.set(STORAGE_KEY, saved)

    const cache = new QueryCache<string>({ storageKey: STORAGE_KEY, isValid: isString, storage })

    expect(cache.peek('0')).toBeUndefined()
  })

  it('keeps working in memory when storage throws (full or blocked)', async () => {
    const cache = new QueryCache<string>({ storageKey: STORAGE_KEY, isValid: isString, storage: fakeStorage(true) })

    await expect(cache.fetch('a', async () => 'A')).resolves.toBe('A')

    expect(cache.peek('a')).toBe('A')
  })

  it('clear also removes the saved entries', async () => {
    const storage = fakeStorage()
    const cache = new QueryCache<string>({ storageKey: STORAGE_KEY, isValid: isString, storage })
    await cache.fetch('a', async () => 'A')

    cache.clear()

    expect(storage.data.has(STORAGE_KEY)).toBe(false)
    expect(new QueryCache<string>({ storageKey: STORAGE_KEY, isValid: isString, storage }).peek('a')).toBeUndefined()
  })
})
