import { useEffect, useMemo, useReducer, useRef, useState, type Dispatch } from 'react'
import { buildFirstPageUrl, fetchLaunchPage, type LaunchPage } from '../api/launches'
import { cacheAndNetwork } from '../cache/cacheAndNetwork'
import { cacheKeyFromUrl } from '../cache/cacheKey'
import { launchPageCache } from '../cache/sharedCache'
import type { Launch } from '../domain/launch'

// One page = one API response of 3 launches (SPEC §3). Page 1 is requested on
// mount; each loadMore() requests the API's `next` URL for the following page.

interface LoadedPage extends LaunchPage {
  url: string
}

interface State {
  pages: LoadedPage[] // in order: index 0 is page 1 for this filter
  pendingUrl: string | null // page the user is waiting for, with nothing cached
  failedUrl: string | null // page whose request failed, with nothing cached
  error: unknown // the failure for failedUrl; null when there is none
  refreshFailed: boolean // a background refresh of an already-shown page failed
}

type Action =
  | { type: 'pageLoaded'; index: number; url: string; page: LaunchPage }
  | { type: 'pageFailed'; index: number; url: string; error: unknown }
  | { type: 'requested'; url: string }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'pageLoaded': {
      // Cached data and its refresh both land here; a refresh replaces the page in place.
      const pages = [...state.pages]
      pages[action.index] = { url: action.url, ...action.page }
      return { ...state, pages, pendingUrl: state.pendingUrl === action.url ? null : state.pendingUrl }
    }
    case 'pageFailed':
      // Rows already shown stay; only remember that the refresh failed (SPEC §6).
      if (state.pages[action.index]) return { ...state, refreshFailed: true }
      return { ...state, pendingUrl: null, failedUrl: action.url, error: action.error }
    case 'requested':
      // A page was asked for (Load More, scroll, or Retry): clear any earlier failure.
      return { ...state, pendingUrl: action.url, failedUrl: null, error: null }
  }
}

// Reads the cache so a cached page 1 is on screen in the very first render.
function createInitialState(firstUrl: string): State {
  const cached = launchPageCache.peek(cacheKeyFromUrl(firstUrl))
  return {
    pages: cached ? [{ url: firstUrl, ...cached }] : [],
    pendingUrl: cached ? null : firstUrl,
    failedUrl: null,
    error: null,
    refreshFailed: false,
  }
}

// URL → unsubscribe, for every page this list has requested.
type Subscriptions = Map<string, () => void>

// Starts cache-and-network for one page. A URL that is already subscribed is
// skipped, so double clicks or repeated triggers never send a duplicate request.
function requestPage(subscriptions: Subscriptions, dispatch: Dispatch<Action>, url: string, index: number) {
  if (subscriptions.has(url)) return
  const unsubscribe = cacheAndNetwork(launchPageCache, cacheKeyFromUrl(url), () => fetchLaunchPage(url), {
    onData: (page) => dispatch({ type: 'pageLoaded', index, url, page }),
    onError: (error) => {
      subscriptions.delete(url) // allow Retry to request it again
      dispatch({ type: 'pageFailed', index, url, error })
    },
  })
  subscriptions.set(url, unsubscribe)
}

// Launches can repeat across pages when the API's data shifts between requests.
function dedupeById(launches: Launch[]): Launch[] {
  const seen = new Set<string>()
  return launches.filter((launch) => {
    if (seen.has(launch.id)) return false
    seen.add(launch.id)
    return true
  })
}

export interface PaginatedLaunches {
  launches: Launch[] // every loaded launch, without duplicates
  pageCount: number // pages loaded so far
  hasMore: boolean
  isInitialLoading: boolean
  isLoadingMore: boolean
  isEmpty: boolean // the filter has no launches at all
  error: unknown // a load failed and nothing is cached for it; null otherwise
  refreshFailed: boolean
  loadMore: () => void
  retry: () => void
}

// Launches for one rocket filter, loaded a page at a time.
// The filter is fixed for the lifetime of the component: to change it, the
// parent remounts the list (App renders <LaunchList key={rocket} />). Remounting
// resets records and pagination (SPEC §1) and unsubscribes the old filter's
// requests, so a late response can never overwrite the new filter's results.
export function usePaginatedLaunches(rocket: string | null): PaginatedLaunches {
  const [firstUrl] = useState(() => buildFirstPageUrl(rocket))
  const [state, dispatch] = useReducer(reducer, firstUrl, createInitialState)
  const subscriptions = useRef<Subscriptions>(new Map())

  useEffect(() => {
    const active = subscriptions.current
    requestPage(active, dispatch, firstUrl, 0)
    return () => {
      active.forEach((unsubscribe) => unsubscribe())
      active.clear()
    }
  }, [firstUrl])

  const launches = useMemo(() => dedupeById(state.pages.flatMap((page) => page.launches)), [state.pages])
  const nextUrl = state.pages.at(-1)?.next ?? null

  function loadMore() {
    if (state.pendingUrl !== null || state.failedUrl !== null || nextUrl === null) return
    // Dispatch first: if the page is cached, requestPage delivers it synchronously.
    dispatch({ type: 'requested', url: nextUrl })
    requestPage(subscriptions.current, dispatch, nextUrl, state.pages.length)
  }

  function retry() {
    if (state.failedUrl === null) return
    dispatch({ type: 'requested', url: state.failedUrl })
    requestPage(subscriptions.current, dispatch, state.failedUrl, state.pages.length)
  }

  return {
    launches,
    pageCount: state.pages.length,
    hasMore: nextUrl !== null,
    isInitialLoading: state.pendingUrl !== null && state.pages.length === 0,
    isLoadingMore: state.pendingUrl !== null && state.pages.length > 0,
    isEmpty: state.pages.length > 0 && launches.length === 0,
    error: state.failedUrl !== null ? state.error : null,
    refreshFailed: state.refreshFailed,
    loadMore,
    retry,
  }
}
