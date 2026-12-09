import { MANUAL_PAGE_LIMIT } from '../config'
import { useInfiniteScroll } from '../hooks/useInfiniteScroll'
import { useMediaQuery } from '../hooks/useMediaQuery'
import { usePaginatedLaunches } from '../hooks/usePaginatedLaunches'
import { errorMessage } from '../utils/errorMessage'
import { LaunchCards } from './LaunchCards'
import { LaunchTable } from './LaunchTable'
import { LoadMoreButton } from './LoadMoreButton'
import { StatusMessage } from './StatusMessage'

// Must match the mobile breakpoint in App.css.
const MOBILE_QUERY = '(max-width: 639px)'

interface LaunchListProps {
  rocket: string | null // null = All Rockets
}

export function LaunchList({ rocket }: LaunchListProps) {
  const list = usePaginatedLaunches(rocket)
  // Pagination state lives in the hook above, so switching layouts keeps it.
  const isMobile = useMediaQuery(MOBILE_QUERY)

  // Load More through page 10; after that, the next page loads on scroll.
  const isInfinite = list.pageCount >= MANUAL_PAGE_LIMIT
  const canLoadMore = list.hasMore && list.error === null
  const sentinelRef = useInfiniteScroll<HTMLDivElement>({
    // Off while a batch is loading: no duplicate requests, and turning it back
    // on re-checks whether the sentinel is still visible.
    enabled: isInfinite && canLoadMore && !list.isLoadingMore,
    onReachEnd: list.loadMore,
    watchKey: list.launches.length,
  })

  if (list.isInitialLoading) {
    return <StatusMessage kind="loading">Loading launches…</StatusMessage>
  }

  if (list.error !== null && list.launches.length === 0) {
    return (
      <StatusMessage kind="error" onRetry={list.retry}>
        <strong>Couldn't load launches.</strong> {errorMessage(list.error)}
      </StatusMessage>
    )
  }

  if (list.isEmpty) {
    return (
      <StatusMessage kind="info">
        {rocket === null ? 'No SpaceX launches found.' : `No launches found for ${rocket}.`}
      </StatusMessage>
    )
  }

  return (
    <section className="launch-list">
      {list.refreshFailed && (
        <StatusMessage kind="info">Couldn't refresh launches. Showing the last loaded results.</StatusMessage>
      )}

      {isMobile ? <LaunchCards launches={list.launches} /> : <LaunchTable launches={list.launches} />}

      {/* Invisible marker after the last row; useInfiniteScroll watches it. */}
      {isInfinite && canLoadMore && <div ref={sentinelRef} className="scroll-sentinel" aria-hidden="true" />}

      <div className="launch-list__footer">
        {list.isLoadingMore && <StatusMessage kind="loading">Loading more launches…</StatusMessage>}
        {list.error !== null && (
          <StatusMessage kind="error" onRetry={list.retry}>
            <strong>Couldn't load more launches.</strong> {errorMessage(list.error)}
          </StatusMessage>
        )}
        {!isInfinite && canLoadMore && <LoadMoreButton isLoading={list.isLoadingMore} onClick={list.loadMore} />}
      </div>
    </section>
  )
}
