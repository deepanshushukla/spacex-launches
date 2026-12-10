import { act, renderHook, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { createDeferred } from '../../../test/deferred'
import { QueryCache } from '../../cache/queryCache/queryCache'
import { useCacheAndNetwork } from './useCacheAndNetwork'

describe('useCacheAndNetwork', () => {
  it('cache miss: reports loading, then the network data', async () => {
    const cache = new QueryCache<string>()
    const deferred = createDeferred<string>()

    const { result } = renderHook(() => useCacheAndNetwork(cache, 'k', () => deferred.promise))

    expect(result.current).toEqual({ data: undefined, error: null, isLoading: true, isRefreshing: false })

    await act(async () => deferred.resolve('fresh'))

    expect(result.current).toEqual({ data: 'fresh', error: null, isLoading: false, isRefreshing: false })
  })

  it('cache hit: shows cached data on the first render while refreshing', async () => {
    const cache = new QueryCache<string>()
    await cache.fetch('k', async () => 'cached')
    const deferred = createDeferred<string>()
    const fetcher = vi.fn(() => deferred.promise)

    const { result } = renderHook(() => useCacheAndNetwork(cache, 'k', fetcher))

    expect(result.current).toEqual({ data: 'cached', error: null, isLoading: false, isRefreshing: true })
    expect(fetcher).toHaveBeenCalledTimes(1)

    await act(async () => deferred.resolve('fresh'))

    expect(result.current).toEqual({ data: 'fresh', error: null, isLoading: false, isRefreshing: false })
  })

  it('failed refresh: keeps the cached data and exposes the error', async () => {
    const cache = new QueryCache<string>()
    await cache.fetch('k', async () => 'cached')
    const failure = new Error('HTTP 503')

    const { result } = renderHook(() =>
      useCacheAndNetwork(cache, 'k', () => Promise.reject(failure)),
    )

    await waitFor(() => expect(result.current.error).toBe(failure))
    expect(result.current).toMatchObject({ data: 'cached', isLoading: false, isRefreshing: false })
  })

  it('failure with nothing cached: exposes the error and stops loading', async () => {
    const cache = new QueryCache<string>()
    const failure = new Error('offline')

    const { result } = renderHook(() =>
      useCacheAndNetwork(cache, 'k', () => Promise.reject(failure)),
    )

    await waitFor(() => expect(result.current.error).toBe(failure))
    expect(result.current).toMatchObject({ data: undefined, isLoading: false })
  })

  it('makes one network call under Strict Mode double mounting', async () => {
    const cache = new QueryCache<string>()
    const fetcher = vi.fn(async () => 'fresh')

    const { result } = renderHook(() => useCacheAndNetwork(cache, 'k', fetcher), {
      wrapper: StrictMode,
    })

    await waitFor(() => expect(result.current.data).toBe('fresh'))
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('does not refetch when re-rendered with a new inline fetcher for the same key', async () => {
    const cache = new QueryCache<string>()
    const fetcher = vi.fn(async () => 'fresh')

    // `() => fetcher()` is a new function on every render.
    const { result, rerender } = renderHook(() => useCacheAndNetwork(cache, 'k', () => fetcher()))
    await waitFor(() => expect(result.current.data).toBe('fresh'))
    rerender()
    rerender()

    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('still fills the cache when unmounted before the response arrives', async () => {
    const cache = new QueryCache<string>()
    const deferred = createDeferred<string>()

    const { unmount } = renderHook(() => useCacheAndNetwork(cache, 'k', () => deferred.promise))
    unmount()
    await act(async () => deferred.resolve('late'))

    expect(cache.peek('k')).toBe('late')
  })

  it('switches to the new key immediately, showing its cached data', async () => {
    const cache = new QueryCache<string>()
    await cache.fetch('b', async () => 'cached B')
    const fetcher = vi.fn(() => new Promise<string>(() => {})) // never settles

    const { result, rerender } = renderHook(({ key }) => useCacheAndNetwork(cache, key, fetcher), {
      initialProps: { key: 'a' },
    })
    expect(result.current.isLoading).toBe(true)

    rerender({ key: 'b' })

    expect(result.current).toMatchObject({ data: 'cached B', isRefreshing: true })
  })

  it('ignores a response for a key it has already moved away from', async () => {
    const cache = new QueryCache<string>()
    const slowA = createDeferred<string>()
    const fastB = createDeferred<string>()
    const fetchers: Record<string, () => Promise<string>> = {
      a: () => slowA.promise,
      b: () => fastB.promise,
    }

    const { result, rerender } = renderHook(
      ({ key }) => useCacheAndNetwork(cache, key, fetchers[key] ?? (() => Promise.reject(new Error()))),
      { initialProps: { key: 'a' } },
    )
    rerender({ key: 'b' })
    await act(async () => fastB.resolve('B'))
    await act(async () => slowA.resolve('A'))

    expect(result.current.data).toBe('B')
  })
})
