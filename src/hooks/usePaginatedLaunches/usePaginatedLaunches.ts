import { useEffect, useMemo, useRef, useState } from 'react'
import { buildFirstPageUrl, fetchLaunchPage, type LaunchPage } from '../../api/launches/launches'
import { cacheAndNetwork } from '../../cache/cacheAndNetwork/cacheAndNetwork'
import { cacheKeyFromUrl } from '../../cache/cacheKey/cacheKey'
import { launchPageCache } from '../../cache/sharedCache/sharedCache'
import type { Launch } from '../../domain/launch'

// Launches for one rocket filter, 3 per page (SPEC §3). Page 1 loads on mount;
// each loadMore() requests the API's `next` URL for the following page.
//
// The filter is fixed for the lifetime of the component: to change it, the
// parent remounts the list (App renders <LaunchList key={rocket} />), which
// resets records and pagination (SPEC §1).

export interface PaginatedLaunches {
  launches: Launch[] // every loaded launch, without duplicates
  pageCount: number // pages loaded so far
  hasMore: boolean
  isInitialLoading: boolean
  isLoadingMore: boolean
  isEmpty: boolean // the filter has no launches at all
  error: unknown // a load failed and nothing is cached for it; null otherwise
  refreshFailed: boolean // a background refresh of an already-shown page failed
  loadMore: () => void
  retry: () => void
}

function cachedPage(url: string): LaunchPage | undefined {
  return launchPageCache.peek(cacheKeyFromUrl(url))
}

export function usePaginatedLaunches(rocket: string | null): PaginatedLaunches {
  const [firstUrl] = useState(() => buildFirstPageUrl(rocket))

  // A cached page 1 is on screen in the very first render.
  const [pages, setPages] = useState<LaunchPage[]>(() => {
    const cached = cachedPage(firstUrl)
    return cached ? [cached] : []
  })
  const [loading, setLoading] = useState(() => cachedPage(firstUrl) === undefined)
  const [failed, setFailed] = useState<{ url: string; error: unknown } | null>(null)
  const [refreshFailed, setRefreshFailed] = useState(false)

  // Refs, not state: they must be up to date immediately, not after a re-render.
  const loadingRef = useRef(false) // blocks a second request while one is in flight
  const mountedRef = useRef(false) // after unmount, late responses are ignored

  function showPage(index: number, page: LaunchPage) {
    setPages((prev) => {
      const next = [...prev]
      next[index] = page // a refresh replaces the page in place
      return next
    })
  }

  // Starts loading a page: shows "Loading…" unless the page is cached, then subscribes.
  function loadPage(url: string, index: number) {
    const isCached = cachedPage(url) !== undefined
    if (!isCached) {
      setLoading(true)
      setFailed(null)
    }
    subscribeToPage(url, index, isCached)
  }

  // Cache-and-network for one page (SPEC §5), via cacheAndNetwork():
  //   - a cached page is delivered at once ('cache'), then the fresh one ('network');
  //   - on failure, a cached page stays on screen with a notice; otherwise show the error.
  // Split from loadPage because page 1's "Loading…" state is already in the initial state.
  function subscribeToPage(url: string, index: number, isCached: boolean) {
    if (!isCached) loadingRef.current = true
    cacheAndNetwork(launchPageCache, cacheKeyFromUrl(url), () => fetchLaunchPage(url), {
      onData: (page, source) => {
        if (!mountedRef.current) return
        showPage(index, page)
        if (source === 'network' && !isCached) {
          loadingRef.current = false
          setLoading(false)
        }
      },
      onError: (error) => {
        if (!mountedRef.current) return
        if (isCached) {
          setRefreshFailed(true)
        } else {
          loadingRef.current = false
          setLoading(false)
          setFailed({ url, error })
        }
      },
    })
  }

  useEffect(() => {
    mountedRef.current = true
    subscribeToPage(firstUrl, 0, cachedPage(firstUrl) !== undefined)
    return () => {
      mountedRef.current = false
    }
    // Runs once per mounted list: firstUrl never changes (see the comment at the top).
    // Late responses after unmount are ignored through mountedRef, so the
    // unsubscribe function cacheAndNetwork() returns isn't needed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [firstUrl])

  const launches = useMemo(() => dedupeById(pages.flatMap((page) => page.launches)), [pages])
  const nextUrl = pages.at(-1)?.next ?? null

  return {
    launches,
    pageCount: pages.length,
    hasMore: nextUrl !== null,
    isInitialLoading: loading && pages.length === 0,
    isLoadingMore: loading && pages.length > 0,
    isEmpty: pages.length > 0 && launches.length === 0,
    error: failed?.error ?? null,
    refreshFailed,
    loadMore: () => {
      if (loadingRef.current || failed !== null || nextUrl === null) return
      loadPage(nextUrl, pages.length)
    },
    retry: () => {
      if (failed !== null) loadPage(failed.url, pages.length)
    },
  }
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
