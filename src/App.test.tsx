import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, type Mock } from 'vitest'
import { createDeferred } from '../test/deferred'
import { fixtureApi, requestUrl } from '../test/fixtureApi'
import { fixtures } from '../test/fixtures'
import { activeObservers, allObservers, scrollSentinelIntoView } from '../test/intersectionObserver'
import { shownMissions, waitForLaunches } from '../test/launchQueries'
import { jsonResponse, stubFetch } from '../test/mockFetch'
import App from './App'

type FetchMock = Mock<typeof fetch>

function stubApi(): FetchMock {
  const fetchMock = stubFetch()
  fetchMock.mockImplementation(async (input) => fixtureApi(new URL(requestUrl(input))))
  return fetchMock
}

function launchRequests(fetchMock: FetchMock): URL[] {
  return fetchMock.mock.calls
    .map(([input]) => new URL(requestUrl(input)))
    .filter((url) => url.pathname.endsWith('/launches/'))
}

async function renderAppWithRockets() {
  render(<App />)
  await screen.findByRole('option', { name: 'Falcon Heavy' })
  await waitForLaunches()
}

describe('App', () => {
  it('renders the page heading', () => {
    stubApi()
    render(<App />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'SpaceX Launch Explorer' }),
    ).toBeInTheDocument()
  })

  it('fills the rocket dropdown from the launcher configurations API', async () => {
    stubApi()
    render(<App />)

    expect(screen.getByText('Loading rockets…')).toBeInTheDocument()
    expect(await screen.findByRole('option', { name: 'Falcon Heavy' })).toBeInTheDocument()
    expect(screen.getAllByRole('option')).toHaveLength(7) // All Rockets + 6 names
    expect(screen.queryByText('Loading rockets…')).not.toBeInTheDocument()
  })

  it('keeps All Rockets usable and explains when the rocket list fails to load', async () => {
    const fetchMock = stubApi()
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(requestUrl(input))
      return url.pathname.endsWith('/launcher_configurations/')
        ? jsonResponse({ detail: 'Throttled' }, 429)
        : fixtureApi(url)
    })
    render(<App />)

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "Couldn't load the rocket list. You can still browse all rockets.",
    )
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['All Rockets'])
    await waitForLaunches()
  })
})

describe('App rocket filtering', () => {
  it('selecting a rocket resets to page 1 and fetches that rocket', async () => {
    const user = userEvent.setup()
    const fetchMock = stubApi()
    await renderAppWithRockets()
    await user.click(screen.getByRole('button', { name: 'Load more' }))
    await waitFor(() => expect(shownMissions()).toHaveLength(6))

    await user.selectOptions(screen.getByRole('combobox', { name: 'Rocket' }), 'Falcon Heavy')
    await screen.findByText('ViaSat-3 F3 (ViaSat-3 Asia-Pacific)')

    expect(shownMissions()).toEqual([
      'ViaSat-3 F3 (ViaSat-3 Asia-Pacific)',
      'Nancy Grace Roman Space Telescope',
      'NROL-97',
    ])
    const last = launchRequests(fetchMock).at(-1)
    expect(last?.searchParams.get('rocket__configuration__name')).toBe('Falcon Heavy')
    expect(last?.searchParams.has('offset')).toBe(false)
  })

  it('switching back to All Rockets shows its cached first page immediately, then refreshes', async () => {
    const user = userEvent.setup()
    const fetchMock = stubApi()
    await renderAppWithRockets()
    const select = screen.getByRole('combobox', { name: 'Rocket' })
    await user.selectOptions(select, 'Starship')
    await screen.findByText('Flight 12')
    const requestsBefore = launchRequests(fetchMock).length

    await user.selectOptions(select, 'All Rockets')

    // No loading state: the cached rows are on screen straight away.
    expect(screen.queryByText('Loading launches…')).not.toBeInTheDocument()
    expect(shownMissions()).toEqual(['NROL-77', 'Starlink Group 15-11', 'Starlink Group 6-90'])
    expect(launchRequests(fetchMock)).toHaveLength(requestsBefore + 1)
  })

  it('a slow response for the previous rocket never replaces the new rocket’s launches', async () => {
    const user = userEvent.setup()
    const slowAll = createDeferred<Response>()
    const fetchMock = stubApi()
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(requestUrl(input))
      const isAllRocketsPage1 =
        url.pathname.endsWith('/launches/') && !url.searchParams.has('rocket__configuration__name')
      return isAllRocketsPage1 ? slowAll.promise : fixtureApi(url)
    })
    render(<App />)
    await screen.findByRole('option', { name: 'Starship' })

    // All Rockets is still loading when the user picks Starship.
    await user.selectOptions(screen.getByRole('combobox', { name: 'Rocket' }), 'Starship')
    await screen.findByText('Flight 12')
    await act(async () => slowAll.resolve(jsonResponse(fixtures.spacexP1)))

    expect(shownMissions()).toEqual(['Flight 12', 'Flight 13', 'Starlink Group 31-1 (Starship Flight 14)'])
  })
})

describe('App infinite scrolling and filters', () => {
  it('changing the rocket during infinite scrolling returns to Load more and drops the old observer', async () => {
    const user = userEvent.setup()
    stubApi()
    await renderAppWithRockets()
    for (let page = 2; page <= 10; page++) {
      await user.click(screen.getByRole('button', { name: 'Load more' }))
      await waitFor(() => expect(shownMissions()).toHaveLength(page * 3))
    }
    await waitFor(() => expect(activeObservers()).toHaveLength(1)) // observer connected for page 11
    scrollSentinelIntoView()
    await screen.findByText('Starlink Group 17-26') // page 11 is showing
    const oldObservers = allObservers().filter((observer) => !observer.disconnected)
    expect(oldObservers).toHaveLength(1)

    await user.selectOptions(screen.getByRole('combobox', { name: 'Rocket' }), 'Starship')
    await screen.findByText('Flight 12')

    expect(shownMissions()).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Load more' })).toBeInTheDocument()
    expect(oldObservers[0]?.disconnected).toBe(true)
    expect(activeObservers()).toHaveLength(0)
  })
})

describe('App integration: API response to screen', () => {
  it('shows a previously selected rocket from cache immediately when re-selected, then refreshes it', async () => {
    const user = userEvent.setup()
    const fetchMock = stubApi()
    await renderAppWithRockets()
    const select = screen.getByRole('combobox', { name: 'Rocket' })
    await user.selectOptions(select, 'Starship')
    await screen.findByText('Flight 12')
    await user.selectOptions(select, 'Falcon Heavy')
    await screen.findByText('NROL-97')
    const starshipRequests = () =>
      launchRequests(fetchMock).filter((url) => url.searchParams.get('rocket__configuration__name') === 'Starship')
    expect(starshipRequests()).toHaveLength(1)
    // From now on Starship requests never answer, so any Starship rows on screen came from the cache.
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(requestUrl(input))
      const isStarship = url.searchParams.get('rocket__configuration__name') === 'Starship'
      return isStarship ? new Promise<Response>(() => {}) : fixtureApi(url)
    })

    await user.selectOptions(select, 'Starship')

    // On screen in the same render as the selection: no loading state.
    expect(screen.queryByText('Loading launches…')).not.toBeInTheDocument()
    expect(shownMissions()).toEqual(['Flight 12', 'Flight 13', 'Starlink Group 31-1 (Starship Flight 14)'])
    expect(starshipRequests()).toHaveLength(2) // the background refresh
  })

  it('renders fallbacks when the API omits mission, rocket, image, details and date', async () => {
    const fetchMock = stubApi()
    fetchMock.mockImplementation(async (input) => {
      const url = new URL(requestUrl(input))
      return url.pathname.endsWith('/launches/') ? jsonResponse(fixtures.missingFields) : fixtureApi(url)
    })
    render(<App />)
    await waitForLaunches()

    const rows = within(screen.getByRole('table', { name: 'SpaceX launches' })).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    const [noMission, noRocketOrImage, noDetailsOrDate] = rows as [HTMLElement, HTMLElement, HTMLElement]
    // Launch 1: `mission` is null → no mission name and no details.
    expect(within(noMission).getByRole('rowheader')).toHaveTextContent('Unknown mission')
    expect(noMission).toHaveTextContent('No details available.')
    // Launch 2: `rocket` and `image` are null.
    expect(within(noRocketOrImage).getAllByRole('cell')[0]).toHaveTextContent('—')
    expect(within(noRocketOrImage).getByRole('img', { name: 'No patch available' })).toBeInTheDocument()
    // Launch 3: no description and no date.
    expect(noDetailsOrDate).toHaveTextContent('No details available.')
    expect(noDetailsOrDate).toHaveTextContent('Date TBD')
  })
})

describe('App rocket filter in the URL', () => {

  it('a shared link (?rocket=Starship) opens with that rocket selected and its launches', async () => {
    window.history.replaceState(null, '', '/?rocket=Starship')
    const fetchMock = stubApi()
    render(<App />)

    expect(await screen.findByText('Flight 12')).toBeInTheDocument()
    expect(screen.getByRole('combobox', { name: 'Rocket' })).toHaveDisplayValue('Starship')
    // Only Starship launches were requested: no wasted All Rockets request first.
    expect(launchRequests(fetchMock).map((url) => url.searchParams.get('rocket__configuration__name'))).toEqual([
      'Starship',
    ])
  })

  it('selecting a rocket puts it in the URL, and All Rockets removes it', async () => {
    const user = userEvent.setup()
    stubApi()
    await renderAppWithRockets()
    const select = screen.getByRole('combobox', { name: 'Rocket' })

    await user.selectOptions(select, 'Falcon Heavy')
    expect(window.location.search).toBe('?rocket=Falcon+Heavy')

    await user.selectOptions(select, 'All Rockets')
    expect(window.location.search).toBe('')
  })

  it('a link naming an unknown rocket falls back to All Rockets once the rocket list loads', async () => {
    window.history.replaceState(null, '', '/?rocket=Nope')
    stubApi()
    render(<App />)

    await screen.findByText('NROL-77') // All Rockets, page 1
    expect(screen.getByRole('combobox', { name: 'Rocket' })).toHaveDisplayValue('All Rockets')
    expect(window.location.search).toBe('')
  })
})
