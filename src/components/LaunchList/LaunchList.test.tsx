import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { StrictMode } from 'react'
import { describe, expect, it, type Mock } from 'vitest'
import { createDeferred } from '../../../test/deferred'
import { fixtureApi, launchesFor, nextPageUrl, pageResponse, requestUrl } from '../../../test/fixtureApi'
import { fixtures } from '../../../test/fixtures'
import { activeObservers, scrollSentinelIntoView } from '../../../test/intersectionObserver'
import { shownMissions, waitForLaunches } from '../../../test/launchQueries'
import { setViewportWidth } from '../../../test/matchMedia'
import { jsonResponse, stubFetch } from '../../../test/mockFetch'
import { LaunchList } from './LaunchList'

type FetchMock = Mock<typeof fetch>

// Routes every request to the paginating fixture API unless a test overrides it.
function stubApi(): FetchMock {
  const fetchMock = stubFetch()
  fetchMock.mockImplementation(async (input) => fixtureApi(new URL(requestUrl(input))))
  return fetchMock
}

// Answers one page (by offset) with `respond`; everything else from the fixture API.
function stubApiWith(offset: string, respond: (url: URL) => Response | Promise<Response>): FetchMock {
  const fetchMock = stubFetch()
  fetchMock.mockImplementation(async (input) => {
    const url = new URL(requestUrl(input))
    return url.searchParams.get('offset') === offset ? respond(url) : fixtureApi(url)
  })
  return fetchMock
}

function launchRequests(fetchMock: FetchMock): string[] {
  return fetchMock.mock.calls.map(([input]) => requestUrl(input)).filter((url) => url.includes('/launches/'))
}

// Clicks Load More and waits for the next page to appear, `times` times.
async function clickLoadMore(user: UserEvent, times: number) {
  for (let i = 0; i < times; i++) {
    const before = shownMissions().length
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    await waitFor(() => expect(shownMissions().length).toBeGreaterThan(before))
  }
}

// The observer is (re)connected in an effect that can run just after the new rows
// render. Scrolling before then would hit nothing, so wait until it is watching.
async function waitForObserver() {
  await waitFor(() => expect(activeObservers()).toHaveLength(1))
}

// Scrolls the sentinel into view and waits for the next page to appear.
async function scrollForNextPage() {
  await waitForObserver()
  const before = shownMissions().length
  scrollSentinelIntoView()
  await waitFor(() => expect(shownMissions().length).toBeGreaterThan(before))
}

describe('LaunchList pagination', () => {
  it('fetches page 1 (3 launches) automatically', async () => {
    const fetchMock = stubApi()
    render(<LaunchList rocket={null} />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading launches')
    await waitForLaunches()

    expect(shownMissions()).toEqual(['NROL-77', 'Starlink Group 15-11', 'Starlink Group 6-90'])
    const requests = launchRequests(fetchMock)
    expect(requests).toHaveLength(1)
    expect(new URL(requests[0] ?? '').searchParams.get('limit')).toBe('3')
  })

  it("Load more requests the API's next URL verbatim and appends that page", async () => {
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
    expect(launchRequests(fetchMock)).toEqual([expect.any(String), nextPageUrl(3)])
  })

  it('loads pages 2–10 with one request per Load more, keeping earlier rows', async () => {
    const user = userEvent.setup()
    const fetchMock = stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    await clickLoadMore(user, 9)

    expect(shownMissions()).toHaveLength(30)
    expect(shownMissions()[0]).toBe('NROL-77')
    expect(launchRequests(fetchMock)).toHaveLength(10)
  })

  it('hides Load more when next is null (7 launches → pages of 3, 3, 1)', async () => {
    const user = userEvent.setup()
    const fetchMock = stubApi()
    render(<LaunchList rocket="Falcon Heavy" />)
    await waitForLaunches()

    await clickLoadMore(user, 2)

    expect(shownMissions()).toHaveLength(7)
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
    expect(launchRequests(fetchMock)).toHaveLength(3)
  })

  it('ignores Load more clicks while the next page is loading', async () => {
    const user = userEvent.setup()
    const page2 = createDeferred<Response>()
    const fetchMock = stubApiWith('3', () => page2.promise)
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    const button = screen.getByRole('button', { name: 'Load more' })
    await user.click(button)
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('status')).toHaveTextContent('Loading more launches')
    await user.click(button)
    await user.click(button)

    expect(launchRequests(fetchMock)).toHaveLength(2)
    expect(shownMissions()).toHaveLength(3)

    await act(async () => page2.resolve(fixtureApi(new URL(nextPageUrl(3)))))

    expect(shownMissions()).toHaveLength(6)
    expect(button).toHaveAttribute('aria-disabled', 'false')
  })

  it('shows a launch only once when it appears on two pages', async () => {
    const user = userEvent.setup()
    // Page 2 repeats page 1's first launch, as happens when offsets shift between requests.
    stubApiWith('3', (url) => {
      const all = launchesFor(url) ?? []
      return pageResponse(url, [...all.slice(0, 3), all[0], ...all.slice(4)])
    })
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    await clickLoadMore(user, 1)

    const missions = shownMissions()
    expect(missions.filter((name) => name === 'NROL-77')).toHaveLength(1)
    expect(missions).toEqual([
      'NROL-77',
      'Starlink Group 15-11',
      'Starlink Group 6-90',
      'Starlink Group 6-82',
      'Starlink Group 6-99',
    ])
  })

  it('shows an empty message when the filter has no launches', async () => {
    stubApi()
    render(<LaunchList rocket="Falcon 1" />)

    expect(await screen.findByText('No launches found for Falcon 1.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('shows an error with Retry when page 1 fails, and Retry loads it', async () => {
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

  it('keeps the shown launches and offers Retry when the next page fails', async () => {
    const user = userEvent.setup()
    let failPage2 = true
    stubApiWith('3', (url) => {
      if (failPage2) {
        failPage2 = false
        return jsonResponse({ detail: 'Throttled' }, 429)
      }
      return fixtureApi(url)
    })
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    await user.click(screen.getByRole('button', { name: 'Load more' }))

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load more launches")
    expect(shownMissions()).toHaveLength(3)

    await user.click(screen.getByRole('button', { name: 'Retry' }))

    await screen.findByText('Starlink Group 15-12')
    expect(shownMissions()).toHaveLength(6)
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

  it('shows a cached page 1 immediately on remount, then refreshes it', async () => {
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

  it.each([375, 750])('shows cards instead of a table on a %ipx-wide phone screen', async (width) => {
    setViewportWidth(width)
    stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    expect(screen.getByRole('list', { name: 'SpaceX launches' })).toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument()
  })

  it('shows the table from 768px (tablet)', async () => {
    setViewportWidth(768)
    stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    expect(screen.getByRole('table', { name: 'SpaceX launches' })).toBeInTheDocument()
  })

  it('keeps the loaded launches when the layout changes size', async () => {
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

    // Tab past the table's scroll region to the button.
    const button = screen.getByRole('button', { name: 'Load more' })
    while (document.activeElement !== button) await user.tab()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(shownMissions()).toHaveLength(6))
    await user.keyboard(' ')
    await waitFor(() => expect(shownMissions()).toHaveLength(9))
  })
})

describe('LaunchList infinite scrolling', () => {
  async function renderAtPage10(fetchMock = stubApi()) {
    const user = userEvent.setup()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()
    await clickLoadMore(user, 9)
    await waitForObserver()
    return { fetchMock, user }
  }

  it('replaces Load more with infinite scrolling once page 10 is shown', async () => {
    await renderAtPage10()

    expect(shownMissions()).toHaveLength(30)
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
    expect(activeObservers()).toHaveLength(1)
  })

  it('does not observe anything during pages 1–9 (Load more is used there)', async () => {
    const user = userEvent.setup()
    stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    for (let page = 1; page < 10; page++) {
      expect(activeObservers()).toHaveLength(0)
      await clickLoadMore(user, 1)
    }
    expect(activeObservers()).toHaveLength(1)
  })

  it('page 11 loads when the sentinel scrolls into view, with exactly one request', async () => {
    const { fetchMock } = await renderAtPage10()

    await scrollForNextPage()

    expect(shownMissions()).toHaveLength(33)
    expect(shownMissions()[30]).toBe('Starlink Group 17-26')
    const requests = launchRequests(fetchMock)
    expect(requests).toHaveLength(11)
    expect(requests[10]).toBe(nextPageUrl(30))
  })

  it('keeps loading one page per scroll until next is null, then stops observing', async () => {
    const { fetchMock } = await renderAtPage10()

    // The fake API has 60 launches for All Rockets: pages 11–20, then next is null.
    for (let page = 11; page <= 20; page++) await scrollForNextPage()

    expect(shownMissions()).toHaveLength(60)
    expect(launchRequests(fetchMock)).toHaveLength(20)
    expect(activeObservers()).toHaveLength(0)
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
  })

  it('stops observing while a page loads, so repeated scrolling sends no duplicate request', async () => {
    const page11 = createDeferred<Response>()
    const fetchMock = stubApiWith('30', () => page11.promise)
    await renderAtPage10(fetchMock)

    scrollSentinelIntoView()
    expect(screen.getByRole('status')).toHaveTextContent('Loading more launches')
    expect(activeObservers()).toHaveLength(0)
    scrollSentinelIntoView()
    scrollSentinelIntoView()

    expect(launchRequests(fetchMock)).toHaveLength(11)

    await act(async () => page11.resolve(fixtureApi(new URL(nextPageUrl(30)))))

    expect(shownMissions()).toHaveLength(33)
    expect(activeObservers()).toHaveLength(1) // watching again for page 12
  })

  it('stops observing after a failed page and offers Retry instead', async () => {
    const fetchMock = stubApiWith('30', () => jsonResponse({ detail: 'down' }, 503))
    await renderAtPage10(fetchMock)

    scrollSentinelIntoView()

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load more launches")
    expect(activeObservers()).toHaveLength(0)
    expect(shownMissions()).toHaveLength(30)
  })

  it('disconnects the observer on unmount', async () => {
    stubApi()
    const user = userEvent.setup()
    const { unmount } = render(<LaunchList rocket={null} />)
    await waitForLaunches()
    await clickLoadMore(user, 9)
    expect(activeObservers()).toHaveLength(1)

    unmount()

    expect(activeObservers()).toHaveLength(0)
  })

  it('works the same with the mobile card layout', async () => {
    setViewportWidth(375)
    const { fetchMock } = await renderAtPage10()

    await scrollForNextPage()

    expect(shownMissions()).toHaveLength(33)
    expect(launchRequests(fetchMock)).toHaveLength(11)
  })
})

describe('LaunchList keyboard focus and announcements', () => {
  async function focusLoadMore(user: UserEvent) {
    const button = screen.getByRole('button', { name: 'Load more' })
    while (document.activeElement !== button) await user.tab()
    return button
  }

  it('keeps focus on Load more while the button stays on screen', async () => {
    const user = userEvent.setup()
    stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    const button = await focusLoadMore(user)
    await user.keyboard('{Enter}')

    await waitFor(() => expect(shownMissions()).toHaveLength(6))
    expect(button).toHaveFocus()
  })

  it('moves focus to the first new launch when Load more gives way to infinite scrolling', async () => {
    const user = userEvent.setup()
    stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    await focusLoadMore(user)
    for (let page = 2; page <= 10; page++) {
      await user.keyboard('{Enter}')
      await waitFor(() => expect(shownMissions()).toHaveLength(page * 3))
    }

    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
    // Launch 28 is the first of page 10, the page that last press loaded.
    expect(screen.getAllByTestId('launch-mission')[27]).toHaveFocus()
  })

  it('moves focus to the first new launch when the last page loads', async () => {
    const user = userEvent.setup()
    stubApi()
    render(<LaunchList rocket="Falcon Heavy" />)
    await waitForLaunches()

    await focusLoadMore(user)
    await user.keyboard('{Enter}') // launches 4–6
    await waitFor(() => expect(shownMissions()).toHaveLength(6))
    await user.keyboard('{Enter}') // launch 7, the last one
    await waitFor(() => expect(shownMissions()).toHaveLength(7))

    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
    expect(screen.getByText('WGS-12 (USSF-206)')).toHaveFocus()
  })

  it('moves focus to the first new launch after a successful Retry', async () => {
    const user = userEvent.setup()
    let failPage11 = true
    stubApiWith('30', (url) => {
      if (failPage11) {
        failPage11 = false
        return jsonResponse({ detail: 'down' }, 503)
      }
      return fixtureApi(url)
    })
    render(<LaunchList rocket={null} />)
    await waitForLaunches()
    await clickLoadMore(user, 9)
    await waitForObserver()
    scrollSentinelIntoView()
    await screen.findByRole('alert')

    const retry = screen.getByRole('button', { name: 'Retry' })
    retry.focus()
    await user.keyboard('{Enter}')

    await screen.findByText('Starlink Group 17-26')
    expect(screen.getByText('Starlink Group 17-26')).toHaveFocus()
  })

  it('announces how many launches are shown after each page loads', async () => {
    const user = userEvent.setup()
    stubApi()
    render(<LaunchList rocket={null} />)
    await waitForLaunches()

    expect(screen.getByText('Showing 3 launches.')).toHaveAttribute('aria-live', 'polite')
    await clickLoadMore(user, 1)
    expect(screen.getByText('Showing 6 launches.')).toHaveAttribute('aria-live', 'polite')
  })
})
