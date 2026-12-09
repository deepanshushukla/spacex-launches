import { useEffect, useEffectEvent, useRef, type RefObject } from 'react'

interface InfiniteScrollOptions {
  enabled: boolean // false while loading, after an error, or when nothing is left
  onReachEnd: () => void
  // Change this after each load (e.g. the number of rows shown). A fresh
  // observer reports immediately if the sentinel is still visible, so a tall
  // screen keeps filling until the sentinel is pushed below the fold.
  watchKey: number
}

// Start loading slightly before the sentinel is on screen, so scrolling feels seamless.
const PRELOAD_MARGIN = '200px'

// Returns a ref for a sentinel element placed after the last row. When the
// sentinel scrolls into view, onReachEnd is called. The observer is
// disconnected on every cleanup: unmount, disable, or a new watchKey.
export function useInfiniteScroll<T extends Element>({
  enabled,
  onReachEnd,
  watchKey,
}: InfiniteScrollOptions): RefObject<T | null> {
  const sentinelRef = useRef<T | null>(null)
  // Always calls the latest onReachEnd without re-creating the observer when it changes.
  const reachEnd = useEffectEvent(onReachEnd)

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!enabled || sentinel === null) return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) reachEnd()
      },
      { rootMargin: PRELOAD_MARGIN },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [enabled, watchKey])

  return sentinelRef
}
