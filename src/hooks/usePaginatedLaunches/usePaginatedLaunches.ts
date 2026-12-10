import { useEffect, useMemo, useReducer, useRef, useState, type Dispatch } from 'react'
import { buildFirstPageUrl, fetchLaunchPage, type LaunchPage } from '../../api/launches/launches'
import { cacheAndNetwork } from '../../cache/cacheAndNetwork/cacheAndNetwork'
import { cacheKeyFromUrl } from '../../cache/cacheKey/cacheKey'
import { launchPageCache } from '../../cache/sharedCache/sharedCache'
import type { Launch } from '../../domain/launch'

// One page = one API response of 3 launches (SPEC §3). Page 1 is requested on
// mount; each loadMore() requests the API's `next` URL for the following page.

interface LoadedPage extends LaunchPage {
  url: string
}

// The page the user is waiting for, if any. Only one page is ever requested at a time.
type Request =
  | { state: 'idle' }
  | { state: 'loading'; url: string } // nothing cached for it yet
  | { state: 'failed'; url: string; error: unknown } // nothing cached, and the request failed

interface State {
  pages: LoadedPage[] // in order: index 0 is page 1 for this filter
  request: Request
  refreshFailed: boolean // a background refresh of an already-shown page failed
}

type Action =
  | { type: 'requested'; url: string }
  | { type: 'pageLoaded'; index: number; url: string; page: LaunchPage }
  | { type: 'pageFailed'; index: number; url: string; error: unknown }

function reducer(state: State, action: Action): State {
  switch (action.type) {
    case 'requested':
      return { ...state, request: { state: 'loading', url: action.url } }
    case 'pageLoaded': {
      // Cached data and its refresh both land here; a refresh replaces the page in place.
      const pages = [...state.pages]
      pages[action.index] = { url: action.url, ...action.page }
      const done = state.request.state === 'loading' && state.request.url === action.url
      return { ...state, pages, request: done ? { state: 'idle' } : state.request }
    }
    case 'pageFailed':
      // A page already on screen keeps its rows; only note the failed refresh (SPEC §6).
      if (state.pages[action.index]) return { ...state, refreshFailed: true }
      return { ...state, request: { state: 'failed', url: action.url, error: action.error } }
  }
}

// Reads the cache so a cached page 1 is on screen in the very first render.
function createInitialState(firstUrl: string): State {
  const cached = launchPageCache.peek(cacheKeyFromUrl(firstUrl))
  return {
    pages: cached ? [{ url: firstUrl, ...cached }] : [],
    request: cached ? { state: 'idle' } : { state: 'loading', url: firstUrl },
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
  const [{ pages, request, refreshFailed }, dispatch] = useReducer(reducer, firstUrl, createInitialState)
  const subscriptions = useRef<Subscriptions>(new Map())

  useEffect(() => {
    const active = subscriptions.current
    requestPage(active, dispatch, firstUrl, 0)
    return () => {
      active.forEach((unsubscribe) => unsubscribe())
      active.clear()
    }
  }, [firstUrl])

  const launches = useMemo(() => dedupeById(pages.flatMap((page) => page.launches)), [pages])
  const nextUrl = pages.at(-1)?.next ?? null

  // Dispatch first: if the page is cached, requestPage delivers it synchronously.
  function load(url: string) {
    dispatch({ type: 'requested', url })
    requestPage(subscriptions.current, dispatch, url, pages.length)
  }

  return {
    launches,
    pageCount: pages.length,
    hasMore: nextUrl !== null,
    isInitialLoading: request.state === 'loading' && pages.length === 0,
    isLoadingMore: request.state === 'loading' && pages.length > 0,
    isEmpty: pages.length > 0 && launches.length === 0,
    error: request.state === 'failed' ? request.error : null,
    refreshFailed,
    // Only when nothing is in flight or failed, so a page is never requested twice.
    loadMore: () => {
      if (request.state === 'idle' && nextUrl !== null) load(nextUrl)
    },
    retry: () => {
      if (request.state === 'failed') load(request.url)
    },
  }
}
