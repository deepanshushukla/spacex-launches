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
  key: string // the key this state belongs to
  data: T | undefined
  error: unknown
  pending: boolean
}

function initialState<T>(cache: QueryCache<T>, key: string): State<T> {
  return { key, data: cache.peek(key), error: null, pending: true }
}

// React binding for cacheAndNetwork() for one key.
// A request starts when the component mounts or `key` changes, never because
// `fetcher` is a new function (callers may pass an inline arrow).
export function useCacheAndNetwork<T>(
  cache: QueryCache<T>,
  key: string,
  fetcher: () => Promise<T>,
): CacheAndNetworkResult<T> {
  // Reading the cache in the initializer means a cache hit renders with data
  // on the very first render: no loading flash.
  const [state, setState] = useState<State<T>>(() => initialState(cache, key))

  // An Effect Event always calls the latest `fetcher` but is not an effect
  // dependency. Without it, an inline fetcher (a new function every render)
  // would restart the effect on every render: an infinite request/render loop.
  const runFetcher = useEffectEvent(() => fetcher())

  useEffect(() => {
    // The unsubscribe function is the cleanup: after the key changes or the
    // component unmounts, late responses for this key are ignored.
    return cacheAndNetwork(cache, key, runFetcher, {
      onData: (data, source) => setState({ key, data, error: null, pending: source === 'cache' }),
      // A failed request never changes the cache, so peek() is the cached data (if any).
      onError: (error) => setState({ key, data: cache.peek(key), error, pending: false }),
    })
  }, [cache, key])

  // When the key has just changed, the effect for it hasn't run yet: show the
  // new key's cached data straight away instead of the previous key's data.
  const current = state.key === key ? state : initialState(cache, key)

  return {
    data: current.data,
    error: current.error,
    isLoading: current.pending && current.data === undefined,
    isRefreshing: current.pending && current.data !== undefined,
  }
}
