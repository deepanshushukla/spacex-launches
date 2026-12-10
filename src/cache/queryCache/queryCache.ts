// An in-memory cache of fetched values, keyed by string. No React here.
//
// It stores the last successful result for each key, and remembers requests
// still in flight, so callers asking for the same key at the same time share one
// network call. Entries live for the app session; nothing expires (SPEC §5).
//
// Optionally (SPEC amendment A4) it also saves entries to storage such as
// localStorage, and a new instance (e.g. after a page reload) starts with them.

// The part of the Web Storage API we use, so tests can pass a fake.
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

export interface PersistOptions<T> {
  storageKey: string // one storage item holds all entries, as a JSON object
  isValid: (value: unknown) => value is T // saved data is untrusted: checked on load
  storage?: KeyValueStorage // defaults to localStorage
}

// localStorage can be missing (no browser) or throw on access (blocked by privacy settings).
function defaultStorage(): KeyValueStorage | undefined {
  try {
    return globalThis.localStorage
  } catch {
    return undefined
  }
}

export class QueryCache<T> {
  private readonly entries = new Map<string, T>()
  private readonly inFlight = new Map<string, Promise<T>>()
  private readonly persist: (PersistOptions<T> & { storage: KeyValueStorage }) | undefined

  constructor(persist?: PersistOptions<T>) {
    const storage = persist?.storage ?? defaultStorage()
    this.persist = persist && storage ? { ...persist, storage } : undefined
    this.load()
  }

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
        if (isCurrent()) {
          this.entries.set(key, value)
          this.save()
        }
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
    this.withStorage((storage, storageKey) => storage.removeItem(storageKey))
  }

  // ---------- persistence (only when PersistOptions were given) ----------

  // Storage problems (full, blocked, corrupt data) must never break the app:
  // the cache simply keeps working in memory.
  private withStorage(action: (storage: KeyValueStorage, storageKey: string) => void): void {
    if (!this.persist) return
    try {
      action(this.persist.storage, this.persist.storageKey)
    } catch {
      // ignored on purpose, see above
    }
  }

  private load(): void {
    this.withStorage((storage, storageKey) => {
      const saved: unknown = JSON.parse(storage.getItem(storageKey) ?? '{}')
      if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return
      for (const [key, value] of Object.entries(saved)) {
        if (this.persist?.isValid(value)) this.entries.set(key, value)
      }
    })
  }

  private save(): void {
    this.withStorage((storage, storageKey) => {
      storage.setItem(storageKey, JSON.stringify(Object.fromEntries(this.entries)))
    })
  }
}
