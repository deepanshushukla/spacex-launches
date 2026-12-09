// An in-memory cache of fetched values, keyed by string. No React here.
//
// It stores the last successful result for each key, and remembers requests
// still in flight, so callers asking for the same key at the same time share one
// network call. Entries live for the app session; nothing expires (SPEC §5).
export class QueryCache<T> {
  private readonly entries = new Map<string, T>()
  private readonly inFlight = new Map<string, Promise<T>>()

  // The cached value for a key, or undefined on a miss. Never makes a request.
  peek(key: string): T | undefined {
    return this.entries.get(key)
  }

  // Runs the fetcher (or joins an identical request already in flight) and
  // stores the result. On failure the promise rejects and any value already
  // cached for the key is left untouched.
  fetch(key: string, fetcher: () => Promise<T>): Promise<T> {
    const pending = this.inFlight.get(key)
    if (pending) return pending

    // `isCurrent` is false if clear() ran while this request was in flight;
    // then its result belongs to a cache that no longer exists and is dropped.
    const isCurrent = () => this.inFlight.get(key) === request
    const request: Promise<T> = fetcher()
      .then((value) => {
        if (isCurrent()) this.entries.set(key, value)
        return value
      })
      .finally(() => {
        if (isCurrent()) this.inFlight.delete(key)
      })

    this.inFlight.set(key, request)
    return request
  }

  clear(): void {
    this.entries.clear()
    this.inFlight.clear()
  }
}
