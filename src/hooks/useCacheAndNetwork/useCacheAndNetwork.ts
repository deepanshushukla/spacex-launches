import { useEffect, useEffectEvent, useState } from 'react'
import { cacheAndNetwork } from '../../cache/cacheAndNetwork/cacheAndNetwork'
import type { QueryCache } from '../../cache/queryCache/queryCache'

export interface CacheAndNetworkResult<T> {
  data: T | undefined
  error: unknown // null when the last request succeeded
  isLoading: boolean // no data yet, request in flight
  isRefreshing: boolean // showing cached data, request in flight
}

interface State<T> {
  data: T | undefined
  error: unknown
  pending: boolean
}

// React binding for cacheAndNetwork() for one fixed key (App uses it for the
// rocket list). A request starts when the component mounts, never because
// `fetcher` is a new function (callers may pass an inline arrow).
// To switch keys, remount the component with a React `key` instead.
export function useCacheAndNetwork<T>(
  cache: QueryCache<T>,
  key: string,
  fetcher: () => Promise<T>,
): CacheAndNetworkResult<T> {
  // Reading the cache in the initializer means a cache hit renders with data
  // on the very first render: no loading flash.
  const [state, setState] = useState<State<T>>(() => ({ data: cache.peek(key), error: null, pending: true }))

  // An Effect Event always calls the latest `fetcher` but is not an effect
  // dependency. Without it, an inline fetcher (a new function every render)
  // would restart the effect on every render: an infinite request/render loop.
  const runFetcher = useEffectEvent(() => fetcher())

  useEffect(() => {
    // The unsubscribe function is the cleanup: after unmount, a late response
    // is ignored (it still fills the cache).
    return cacheAndNetwork(cache, key, runFetcher, {
      onData: (data, source) => setState({ data, error: null, pending: source === 'cache' }),
      // A failed request never changes the cache, so peek() is the cached data (if any).
      onError: (error) => setState({ data: cache.peek(key), error, pending: false }),
    })
  }, [cache, key])

  return {
    data: state.data,
    error: state.error,
    isLoading: state.pending && state.data === undefined,
    isRefreshing: state.pending && state.data !== undefined,
  }
}
