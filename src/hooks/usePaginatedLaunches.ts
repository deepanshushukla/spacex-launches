import { useEffect, useMemo, useReducer, useRef, useState, type Dispatch } from 'react'
import { buildFirstBatchUrl, fetchLaunchBatch, type LaunchBatch } from '../api/launches'
import { cacheAndNetwork } from '../cache/cacheAndNetwork'
import { cacheKeyFromUrl } from '../cache/cacheKey'
import { launchBatchCache } from '../cache/sharedCache'
import { PAGE_SIZE } from '../config'
import type { Launch } from '../domain/launch'

// Two sizes are in play (SPEC amendment A1):
//   - a batch is one API response (30 launches), fetched and cached by URL;
//   - a page is the 3 launches revealed by one "Load more".
// The user only ever sees pages. A batch is requested when a page needs
// launches beyond the batches already loaded.

interface LoadedBatch extends LaunchBatch {
  url: string
}

interface State {
  batches: LoadedBatch[] // in API order: index 0 is the first batch for this filter
  visibleCount: number // how many launches the user has revealed
  pendingUrl: string | null // batch the user is waiting for, with nothing cached
  failedUrl: string | null // batch whose request failed, with nothing cached
  error: unknown // the failure for failedUrl; null when there is none
  refreshFailed: boolean // a background refresh of an already-shown batch failed
}

type Action =
  | { type: 'batchLoaded'; index: number; url: string; batch: LaunchBatch }
  | { type: 'batchFailed'; index: number; url: string; error: unknown }
  | { type: 'showMore'; fetchUrl: string | null }
  | { type: 'retry' }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'batchLoaded': {
      // Cached data and its refresh both land here; a refresh replaces the batch in place.
      const batches = [...state.batches]
      batches[action.index] = { url: action.url, ...action.batch }
      return { ...state, batches, pendingUrl: state.pendingUrl === action.url ? null : state.pendingUrl }
    }
    case 'batchFailed':
      // Rows already shown stay; only remember that the refresh failed (SPEC §6).
      if (state.batches[action.index]) return { ...state, refreshFailed: true }
      return { ...state, pendingUrl: null, failedUrl: action.url, error: action.error }
    case 'showMore':
      return {
        ...state,
        visibleCount: state.visibleCount + PAGE_SIZE,
        pendingUrl: action.fetchUrl ?? state.pendingUrl,
      }
    case 'retry':
      return { ...state, pendingUrl: state.failedUrl, failedUrl: null, error: null }
  }
}

// Reads the cache so a cached first batch is on screen in the very first render.
function createInitialState(firstUrl: string): State {
  const cached = launchBatchCache.peek(cacheKeyFromUrl(firstUrl))
  return {
    batches: cached ? [{ url: firstUrl, ...cached }] : [],
    visibleCount: PAGE_SIZE,
    pendingUrl: cached ? null : firstUrl,
    failedUrl: null,
    error: null,
    refreshFailed: false,
  }
}

// URL → unsubscribe, for every batch this list has requested.
type Subscriptions = Map<string, () => void>

// Starts cache-and-network for one batch. A URL that is already subscribed is
// skipped, so double clicks or repeated triggers never send a duplicate request.
function requestBatch(subscriptions: Subscriptions, dispatch: Dispatch<Action>, url: string, index: number) {
  if (subscriptions.has(url)) return
  const unsubscribe = cacheAndNetwork(launchBatchCache, cacheKeyFromUrl(url), () => fetchLaunchBatch(url), {
    onData: (batch) => dispatch({ type: 'batchLoaded', index, url, batch }),
    onError: (error) => {
      subscriptions.delete(url) // allow Retry to request it again
      dispatch({ type: 'batchFailed', index, url, error })
    },
  })
  subscriptions.set(url, unsubscribe)
}

function dedupeById(launches: Launch[]): Launch[] {
  const seen = new Set<string>()
  return launches.filter((launch) => {
    if (seen.has(launch.id)) return false
    seen.add(launch.id)
    return true
  })
}

export interface PaginatedLaunches {
  launches: Launch[] // the revealed launches, without duplicates
  pageCount: number // pages revealed so far (1 after the first load)
  hasMore: boolean
  isInitialLoading: boolean
  isLoadingMore: boolean
  isEmpty: boolean // the filter has no launches at all
  error: unknown // a load failed and nothing is cached for it; null otherwise
  refreshFailed: boolean
  loadMore: () => void
  retry: () => void
}

// Launches for one rocket filter, revealed a page at a time.
// The filter is fixed for the lifetime of the component: to change it, the
// parent remounts the list (App renders <LaunchList key={rocket} />). Remounting
// resets records and pagination (SPEC §1) and unsubscribes the old filter's
// requests, so a late response can never overwrite the new filter's results.
export function usePaginatedLaunches(rocket: string | null): PaginatedLaunches {
  const [firstUrl] = useState(() => buildFirstBatchUrl(rocket))
  const [state, dispatch] = useReducer(reducer, firstUrl, createInitialState)
  const subscriptions = useRef<Subscriptions>(new Map())

  useEffect(() => {
    const active = subscriptions.current
    requestBatch(active, dispatch, firstUrl, 0)
    return () => {
      active.forEach((unsubscribe) => unsubscribe())
      active.clear()
    }
  }, [firstUrl])

  const allLaunches = useMemo(
    () => dedupeById(state.batches.flatMap((batch) => batch.launches)),
    [state.batches],
  )
  const launches = useMemo(() => allLaunches.slice(0, state.visibleCount), [allLaunches, state.visibleCount])
  const nextUrl = state.batches.at(-1)?.next ?? null
  const hasMore = state.visibleCount < allLaunches.length || nextUrl !== null

  function loadMore() {
    if (state.pendingUrl !== null || state.failedUrl !== null || !hasMore) return
    const needsNextBatch = state.visibleCount + PAGE_SIZE > allLaunches.length
    const fetchUrl = needsNextBatch ? nextUrl : null
    // Dispatch first: if the batch is cached, requestBatch delivers it synchronously.
    dispatch({ type: 'showMore', fetchUrl })
    if (fetchUrl !== null) requestBatch(subscriptions.current, dispatch, fetchUrl, state.batches.length)
  }

  function retry() {
    if (state.failedUrl === null) return
    dispatch({ type: 'retry' })
    requestBatch(subscriptions.current, dispatch, state.failedUrl, state.batches.length)
  }

  return {
    launches,
    pageCount: Math.ceil(state.visibleCount / PAGE_SIZE),
    hasMore,
    isInitialLoading: state.pendingUrl !== null && state.batches.length === 0,
    isLoadingMore: state.pendingUrl !== null && state.batches.length > 0,
    isEmpty: state.batches.length > 0 && allLaunches.length === 0,
    error: state.failedUrl !== null ? state.error : null,
    refreshFailed: state.refreshFailed,
    loadMore,
    retry,
  }
}
