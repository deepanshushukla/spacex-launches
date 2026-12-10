import type { QueryCache } from '../queryCache/queryCache'

export interface CacheAndNetworkCallbacks<T> {
  // Called with cached data first (if any), then again with fresh network data.
  onData: (data: T, source: 'cache' | 'network') => void
  // Called when the network request fails. Cached data already delivered stays valid.
  onError: (error: unknown) => void
}

// Apollo's `cache-and-network` fetch policy, without React:
//   1. If the key is cached, deliver that data immediately (synchronously).
//   2. Always make a network request (shared with identical in-flight requests).
//   3. On success the cache is updated and the fresh data is delivered.
//   4. On failure the error is reported and the cached data is left alone.
// Returns an unsubscribe function. After calling it no callbacks fire, but the
// request still completes and fills the cache for the next reader.
export function cacheAndNetwork<T>(
  cache: QueryCache<T>,
  key: string,
  fetcher: () => Promise<T>,
  callbacks: CacheAndNetworkCallbacks<T>,
): () => void {
  let subscribed = true

  const cached = cache.peek(key)
  if (cached !== undefined) {
    callbacks.onData(cached, 'cache')
  }

  cache.fetch(key, fetcher).then(
    (fresh) => {
      if (subscribed) callbacks.onData(fresh, 'network')
    },
    (error: unknown) => {
      if (subscribed) callbacks.onError(error)
    },
  )

  return () => {
    subscribed = false
  }
}
