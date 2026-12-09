import { act, render, screen } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { StrictMode } from 'react'
import { describe, expect, it, type Mock } from 'vitest'
import { createDeferred } from '../../test/deferred'
import { fixtureApi, requestUrl } from '../../test/fixtureApi'
import { fixtures, SPACEX_P1_NEXT } from '../../test/fixtures'
import { shownMissions, waitForLaunches } from '../../test/launchQueries'
import { setViewportWidth } from '../../test/matchMedia'
import { jsonResponse, stubFetch } from '../../test/mockFetch'
import { LaunchList } from './LaunchList'

type FetchMock = Mock<typeof fetch>

// Routes every request to the fixture API unless a test overrides it.
function stubApi(): FetchMock {
  const fetchMock = stubFetch()
  fetchMock.mockImplementation(async (input) => fixtureApi(new URL(requestUrl(input))))
  return fetchMock
}

function launchRequests(fetchMock: FetchMock): string[] {
  return fetchMock.mock.calls.map(([input]) => requestUrl(input)).filter((url) => url.includes('/launches/'))
}

async function clickLoadMore(user: UserEvent, times: number) {
  for (let i = 0; i < times; i++) {
    await user.click(screen.getByRole('button', { name: 'Load more' }))
  }
}

describe('LaunchList pagination', () => {
  it('fetches the first batch automatically and shows the first 3 launches', async () => {
    const fetchMock = stubApi()
    render(<LaunchList rocket={null} />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading launches')
    await waitForLaunches()

    expect(shownMissions()).toEqual(['NROL-77', 'Starlink Group 15-11', 'Starlink Group 6-90'])
    expect(launchRequests(fetchMock)).toHaveLength(1)
  })

  it('Load more appends the next 3 launches from memory, without a network request', async () => {
    const user = userEvent.setup()
    const fetchMock = stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    await clickLoadMore(user, 1)

    expect(shownMissions()).toEqual([
      'NROL-77',
      'Starlink Group 15-11',
      'Starlink Group 6-90',
      'Starlink Group 15-12',
      'Starlink Group 6-82',
      'Starlink Group 6-99',
    ])
    expect(launchRequests(fetchMock)).toHaveLength(1)
  })

  it('serves pages 2–10 from the first batch: 30 launches, still one request', async () => {
    const user = userEvent.setup()
    const fetchMock = stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    await clickLoadMore(user, 9)

    expect(shownMissions()).toHaveLength(30)
    expect(launchRequests(fetchMock)).toHaveLength(1)
  })

  it("page 11 makes exactly one request, for the API's next URL, and keeps earlier rows", async () => {
    const user = userEvent.setup()
    const fetchMock = stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    await clickLoadMore(user, 10)
    await screen.findByText('Starlink Group 17-26') // first launch of batch 2

    const requests = launchRequests(fetchMock)
    expect(requests).toHaveLength(2)
    expect(requests[1]).toBe(SPACEX_P1_NEXT)
    const missions = shownMissions()
    expect(missions).toHaveLength(33)
    expect(missions[0]).toBe('NROL-77')
    expect(missions.slice(30)).toEqual(['Starlink Group 17-26', 'Starlink Group 6-108', 'Starlink Group 17-23'])
  })

  it('hides Load more once every launch is shown and next is null (7 launches → 3, 3, 1)', async () => {
    const user = userEvent.setup()
    const fetchMock = stubApi()
    render(<LaunchList rocket="Falcon Heavy" />)
    await waitForLaunches()

    await clickLoadMore(user, 1)
    expect(shownMissions()).toHaveLength(6)
    await clickLoadMore(user, 1)

    expect(shownMissions()).toHaveLength(7)
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
    expect(launchRequests(fetchMock)).toHaveLength(1)
  })

  it('ignores Load more clicks while the next batch is loading', async () => {
    const user = userEvent.setup()
    const batch2 = createDeferred<Response>()
    const fetchMock = stubApi()
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(requestUrl(input))
      return url.searchParams.get('offset') === '30' ? batch2.promise : fixtureApi(url)
    })
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    await clickLoadMore(user, 10)
    const button = screen.getByRole('button', { name: 'Load more' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Loading more launches')
    await user.click(button)
    await user.click(button)

    expect(launchRequests(fetchMock)).toHaveLength(2)
    expect(shownMissions()).toHaveLength(30)

    await act(async () => batch2.resolve(jsonResponse(fixtures.spacexP2)))

    expect(shownMissions()).toHaveLength(33)
    expect(button).toHaveAttribute('aria-disabled', 'false')
  })

  it('shows a launch only once when it appears in two batches', async () => {
    const user = userEvent.setup()
    const p1 = fixtures.spacexP1 as { results: unknown[] }
    const p2 = fixtures.spacexP2 as { results: unknown[] }
    // Batch 2 starts with batch 1's first launch, as happens when offsets shift.
    const overlappingP2 = { ...p2, results: [p1.results[0], ...p2.results.slice(1)] }
    const fetchMock = stubApi()
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(requestUrl(input))
      return url.searchParams.get('offset') === '30' ? jsonResponse(overlappingP2) : fixtureApi(url)
    })
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    await clickLoadMore(user, 10)
    await screen.findByText('Starlink Group 6-108') // second launch of batch 2

    const missions = shownMissions()
    expect(missions.filter((name) => name === 'NROL-77')).toHaveLength(1)
    expect(new Set(missions).size).toBe(missions.length)
    expect(missions[30]).toBe('Starlink Group 6-108')
  })

  it('shows an empty message when the filter has no launches', async () => {
    stubApi()
    render(<LaunchList rocket="Falcon 1" />)

    expect(await screen.findByText('No launches found for Falcon 1.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('shows an error with Retry when the first batch fails, and Retry loads it', async () => {
    const user = userEvent.setup()
    const fetchMock = stubApi()
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'down' }, 503))
    render(<LaunchList rocket={null} />)

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load launches")
    await user.click(screen.getByRole('button', { name: 'Retry' }))

    await waitForLaunches()
    expect(shownMissions()).toHaveLength(3)
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('keeps the shown launches and offers Retry when the next batch fails', async () => {
    const user = userEvent.setup()
    let failBatch2 = true
    const fetchMock = stubApi()
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(requestUrl(input))
      if (url.searchParams.get('offset') === '30' && failBatch2) {
        failBatch2 = false
        return jsonResponse({ detail: 'Throttled' }, 429)
      }
      return fixtureApi(url)
    })
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    await clickLoadMore(user, 10)

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load more launches")
    expect(shownMissions()).toHaveLength(30)

    await user.click(screen.getByRole('button', { name: 'Retry' }))

    await screen.findByText('Starlink Group 17-26')
    expect(shownMissions()).toHaveLength(33)
  })

  it('makes one request under Strict Mode double mounting', async () => {
    const fetchMock = stubApi()
    render(
      <StrictMode>
        <LaunchList rocket={null} />
      </StrictMode>,
    )
    await waitForLaunches()

    expect(launchRequests(fetchMock)).toHaveLength(1)
  })

  it('shows a cached first batch immediately on remount, then refreshes it', async () => {
    const fetchMock = stubApi()
    const first = render(<LaunchList rocket={null} />)
    await waitForLaunches()
    first.unmount()

    render(<LaunchList rocket={null} />)

    // Synchronously on the first render: no loading state, cached rows already shown.
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
    expect(shownMissions()).toHaveLength(3)
    expect(launchRequests(fetchMock)).toHaveLength(2) // the background refresh
  })
})

describe('LaunchList states and layout', () => {
  it.each([
    [429, 'The launch service is limiting requests (HTTP 429). Wait a few minutes, then try again.'],
    [503, 'The launch service is having problems (HTTP 503). Try again shortly.'],
  ])('explains an HTTP %i on the first load', async (status, message) => {
    const fetchMock = stubApi()
    fetchMock.mockResolvedValueOnce(jsonResponse({ detail: 'x' }, status))
    render(<LaunchList rocket={null} />)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent("Couldn't load launches")
    expect(alert).toHaveTextContent(message)
  })

  it('explains a network failure on the first load', async () => {
    const fetchMock = stubApi()
    fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    render(<LaunchList rocket={null} />)

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't reach the launch service")
  })

  it('keeps cached launches and shows a notice when the background refresh fails', async () => {
    const fetchMock = stubApi()
    const first = render(<LaunchList rocket={null} />)
    await waitForLaunches()
    first.unmount()
    fetchMock.mockImplementation(async () => jsonResponse({ detail: 'down' }, 503))

    render(<LaunchList rocket={null} />)

    expect(await screen.findByRole('status')).toHaveTextContent("Couldn't refresh launches")
    expect(shownMissions()).toEqual(['NROL-77', 'Starlink Group 15-11', 'Starlink Group 6-90'])
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument()
  })

  it('uses a different empty message for All Rockets', async () => {
    const fetchMock = stubApi()
    fetchMock.mockImplementation(async () => jsonResponse(fixtures.empty))
    render(<LaunchList rocket={null} />)

    expect(await screen.findByText('No SpaceX launches found.')).toBeInTheDocument()
  })

  it('shows a table on desktop', async () => {
    stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    expect(screen.getByRole('table', { name: 'SpaceX launches' })).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: 'SpaceX launches' })).not.toBeInTheDocument()
  })

  it('shows cards instead of a table on mobile', async () => {
    setViewportWidth(375)
    stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    expect(screen.getByRole('list', { name: 'SpaceX launches' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument()
  })

  it('keeps the revealed launches when the layout changes size', async () => {
    const user = userEvent.setup()
    stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()
    await clickLoadMore(user, 2)

    act(() => setViewportWidth(375))

    expect(screen.getByRole('list', { name: 'SpaceX launches' })).toBeInTheDocument()
    expect(shownMissions()).toHaveLength(9)
  })

  it('Load more works from the keyboard (Tab to it, then Enter or Space)', async () => {
    const user = userEvent.setup()
    stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    // Tab past the table's scroll region and the patch images to the button.
    const button = screen.getByRole('button', { name: 'Load more' })
    while (document.activeElement !== button) await user.tab()
    await user.keyboard('{Enter}')
    expect(shownMissions()).toHaveLength(6)
    await user.keyboard(' ')
    expect(shownMissions()).toHaveLength(9)
  })
})
