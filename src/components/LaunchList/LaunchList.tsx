import { MANUAL_PAGE_LIMIT } from '../../config'
import { useFocusNewLaunch } from '../../hooks/useFocusNewLaunch/useFocusNewLaunch'
import { useMediaQuery } from '../../hooks/useMediaQuery/useMediaQuery'
import { usePaginatedLaunches } from '../../hooks/usePaginatedLaunches/usePaginatedLaunches'
import { errorMessage } from '../../utils/errorMessage/errorMessage'
import { LaunchCards } from '../LaunchCards/LaunchCards'
import { LaunchTable } from '../LaunchTable/LaunchTable'
import { LoadMore } from '../LoadMore/LoadMore'
import { StatusMessage } from '../StatusMessage/StatusMessage'

// Must match the mobile breakpoint in App.css.
const MOBILE_QUERY = '(max-width: 767px)'

interface LaunchListProps {
  rocket: string | null // null = All Rockets
}

// The launches for one rocket: loading / error / empty states, the table or
// cards, and the control that loads the next page.
export function LaunchList({ rocket }: LaunchListProps) {
  const list = usePaginatedLaunches(rocket)
  // Pagination state lives in the hook above, so switching layouts keeps it.
  const isMobile = useMediaQuery(MOBILE_QUERY)
  const { listRef, expectNewLaunches } = useFocusNewLaunch(list.launches.length)

  // Pressing a button may remove it once new launches arrive; see useFocusNewLaunch.
  function pressLoadMore() {
    expectNewLaunches()
    list.loadMore()
  }
  function pressRetry() {
    expectNewLaunches()
    list.retry()
  }

  if (list.isInitialLoading) {
    return <StatusMessage kind="loading">Loading launches…</StatusMessage>
  }
  if (list.error !== null && list.launches.length === 0) {
    return (
      <StatusMessage kind="error" onRetry={pressRetry}>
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

  const count = list.launches.length
  // Load More through page 10; after that, the next page loads on scroll (SPEC §3).
  const isInfinite = list.pageCount >= MANUAL_PAGE_LIMIT

  return (
    <section className="launch-list" ref={listRef}>
      {/* Always rendered, so screen readers hear each change: "Showing 6 launches." */}
      <p className="visually-hidden" aria-live="polite" aria-atomic="true">
        {`Showing ${count} ${count === 1 ? 'launch' : 'launches'}.`}
      </p>

      {list.refreshFailed && (
        <StatusMessage kind="info">Couldn't refresh launches. Showing the last loaded results.</StatusMessage>
      )}

      {isMobile ? <LaunchCards launches={list.launches} /> : <LaunchTable launches={list.launches} />}

      <div className="launch-list__footer">
        {list.isLoadingMore && <StatusMessage kind="loading">Loading more launches…</StatusMessage>}
        {list.error !== null && (
          <StatusMessage kind="error" onRetry={pressRetry}>
            <strong>Couldn't load more launches.</strong> {errorMessage(list.error)}
          </StatusMessage>
        )}
        {list.hasMore && list.error === null && (
          <LoadMore
            mode={isInfinite ? 'scroll' : 'button'}
            isLoading={list.isLoadingMore}
            // Scrolling never moves focus, so only the button path calls expectNewLaunches.
            onLoadMore={isInfinite ? list.loadMore : pressLoadMore}
            watchKey={count}
          />
        )}
      </div>
    </section>
  )
}
