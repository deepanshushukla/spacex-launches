import { usePaginatedLaunches } from '../hooks/usePaginatedLaunches'
import { LoadMoreButton } from './LoadMoreButton'

interface LaunchListProps {
  rocket: string | null // null = All Rockets
}

// Minimal markup for milestone 5; milestone 6 replaces the <ul> with the
// table / card layouts and adds error messages per error kind.
export function LaunchList({ rocket }: LaunchListProps) {
  const list = usePaginatedLaunches(rocket)

  if (list.isInitialLoading) {
    return <p role="status">Loading launches…</p>
  }

  if (list.error !== null && list.launches.length === 0) {
    return (
      <div role="alert">
        <p>Couldn't load launches.</p>
        <button type="button" onClick={list.retry}>
          Retry
        </button>
      </div>
    )
  }

  if (list.isEmpty) {
    return <p>{rocket === null ? 'No launches found.' : `No launches found for ${rocket}.`}</p>
  }

  return (
    <section>
      <ul aria-label="Launches">
        {list.launches.map((launch) => (
          <li key={launch.id}>{launch.missionName ?? 'Unknown mission'}</li>
        ))}
      </ul>

      {list.isLoadingMore && <p role="status">Loading more launches…</p>}

      {list.error !== null ? (
        <div role="alert">
          <p>Couldn't load more launches.</p>
          <button type="button" onClick={list.retry}>
            Retry
          </button>
        </div>
      ) : (
        list.hasMore && <LoadMoreButton isLoading={list.isLoadingMore} onClick={list.loadMore} />
      )}
    </section>
  )
}
