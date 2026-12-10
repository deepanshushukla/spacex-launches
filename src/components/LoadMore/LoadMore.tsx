import { useInfiniteScroll } from '../../hooks/useInfiniteScroll/useInfiniteScroll'

interface LoadMoreProps {
  // 'button' for pages 1–10, 'scroll' from page 10 on, so page 11+ load by scrolling (SPEC §3).
  mode: 'button' | 'scroll'
  isLoading: boolean
  onLoadMore: () => void
  // The number of launches shown. When it changes, scroll mode re-checks whether the
  // sentinel is still visible, so a tall screen keeps filling.
  watchKey: number
}

// The "next page" control, in one of two forms:
//  - button: a Load more button. While loading it uses aria-disabled instead of
//    `disabled`, so it keeps keyboard focus, and clicks are ignored.
//  - scroll: an invisible sentinel after the last row; when it scrolls into view,
//    onLoadMore runs. Observing pauses while a page loads, so scrolling can't send
//    a duplicate request.
export function LoadMore({ mode, isLoading, onLoadMore, watchKey }: LoadMoreProps) {
  // Hooks can't be called conditionally, so the hook always runs and is simply
  // disabled in button mode (there is no sentinel to observe then).
  const sentinelRef = useInfiniteScroll<HTMLDivElement>({
    enabled: mode === 'scroll' && !isLoading,
    onReachEnd: onLoadMore,
    watchKey,
  })

  if (mode === 'scroll') {
    return <div ref={sentinelRef} className="scroll-sentinel" aria-hidden="true" />
  }

  return (
    <button
      type="button"
      className="button button--primary"
      aria-disabled={isLoading}
      onClick={isLoading ? undefined : onLoadMore}
    >
      Load more
    </button>
  )
}
