import { expect, test, type Page, type Route } from '@playwright/test'
import { readFileSync } from 'node:fs'

// ---------- Fake API: every non-localhost request is answered here ----------

function fixture(name: string): string {
  return readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8')
}

function fixtureResults(name: string): unknown[] {
  const parsed: unknown = JSON.parse(fixture(name))
  if (typeof parsed === 'object' && parsed !== null && 'results' in parsed && Array.isArray(parsed.results)) {
    return parsed.results
  }
  throw new Error(`fixture ${name} has no results`)
}

// Launches the fake API holds, per rocket filter (null = All Rockets: 60 launches).
const LAUNCHES = new Map<string | null, unknown[]>([
  [null, [...fixtureResults('launches-spacex-p1'), ...fixtureResults('launches-spacex-p2')]],
  ['Falcon Heavy', fixtureResults('launches-falcon-heavy')],
  ['Starship', fixtureResults('launches-starship')],
])

// One page for the request, honouring limit/offset and returning a `next` URL
// (lldev host, API parameter order) until the launches run out, like the real API.
function launchesPage(url: URL): string | undefined {
  const rocket = url.searchParams.get('rocket__configuration__name')
  const launches = LAUNCHES.get(rocket)
  if (!launches) return undefined
  const limit = Number(url.searchParams.get('limit') ?? '10')
  const offset = Number(url.searchParams.get('offset') ?? '0')
  let next: string | null = null
  if (offset + limit < launches.length) {
    const nextUrl = new URL('https://lldev.thespacedevs.com/2.3.0/launches/')
    nextUrl.searchParams.set('limit', String(limit))
    nextUrl.searchParams.set('offset', String(offset + limit))
    nextUrl.searchParams.set('rocket__configuration__manufacturer__name', 'SpaceX')
    if (rocket !== null) nextUrl.searchParams.set('rocket__configuration__name', rocket)
    next = nextUrl.toString()
  }
  return JSON.stringify({ count: launches.length, next, previous: null, results: launches.slice(offset, offset + limit) })
}

// A small image for every thumbnail URL, except ones containing "invalid", which fail.
const PATCH_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#3b82f6"/></svg>'

type Override = (url: URL) => { status: number; body: string } | undefined

interface FakeApi {
  launchRequests: URL[]
}

async function mockApi(page: Page, override?: Override): Promise<FakeApi> {
  const api: FakeApi = { launchRequests: [] }

  await page.route(
    (url) => url.hostname !== 'localhost',
    async (route: Route) => {
      const url = new URL(route.request().url())
      if (url.pathname.endsWith('/launches/')) api.launchRequests.push(url)

      const custom = override?.(url)
      if (custom) return route.fulfill({ status: custom.status, contentType: 'application/json', body: custom.body })

      if (url.pathname.endsWith('/launcher_configurations/')) {
        return route.fulfill({ contentType: 'application/json', body: fixture('launcher-configurations-spacex') })
      }
      if (url.pathname.endsWith('/launches/')) {
        const body = launchesPage(url)
        if (body) return route.fulfill({ contentType: 'application/json', body })
      }
      if (/\.(jpe?g|png|webp)$/i.test(url.pathname) && !url.hostname.includes('invalid')) {
        return route.fulfill({ contentType: 'image/svg+xml', body: PATCH_SVG })
      }
      // Anything unexpected fails loudly instead of reaching a real server.
      return route.abort('blockedbyclient')
    },
  )
  return api
}

// ---------- Helpers ----------

const missions = (page: Page) => page.getByTestId('launch-mission')

async function loadPages2To10(page: Page) {
  const loadMore = page.getByRole('button', { name: 'Load more' })
  for (let shown = 3; shown < 30; shown += 3) {
    await loadMore.click()
    await expect(missions(page)).toHaveCount(shown + 3)
  }
}

async function pageScrollsSideways(page: Page): Promise<boolean> {
  return page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)
}

// ---------- Specs ----------

test.describe('desktop (1280 × 900)', () => {
  test.use({ viewport: { width: 1280, height: 900 } })

  test('browse: table, Load More to page 10, infinite scroll from page 11, then filter', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/')

    const table = page.getByRole('table', { name: 'SpaceX launches' })
    await expect(table.getByRole('columnheader')).toHaveText([
      'Mission Name',
      'Rocket Name',
      'Launch Date',
      'Details',
      'Patch',
    ])
    await expect(missions(page)).toHaveText(['NROL-77', 'Starlink Group 15-11', 'Starlink Group 6-90'])
    await expect(page.getByRole('img', { name: 'NROL-77 patch' })).toBeVisible()

    await loadPages2To10(page)
    await expect(page.getByRole('button', { name: 'Load more' })).toHaveCount(0)
    expect(api.launchRequests).toHaveLength(10) // one request per page of 3

    // Page 11: scrolling to the bottom triggers the IntersectionObserver.
    // (If the sentinel is still within the preload margin afterwards, page 12 may
    // follow at once; that is intended, so only page 11 is asserted exactly.)
    await page.mouse.wheel(0, 20_000)
    await expect(missions(page).nth(30)).toHaveText('Starlink Group 17-26')
    expect(api.launchRequests[10]?.searchParams.get('offset')).toBe('30')

    // Changing the filter resets to page 1 of that rocket, with Load More back.
    await page.getByRole('combobox', { name: 'Rocket' }).selectOption('Falcon Heavy')
    await expect(missions(page)).toHaveText(['ViaSat-3 F3 (ViaSat-3 Asia-Pacific)', 'Nancy Grace Roman Space Telescope', 'NROL-97'])
    await expect(page.getByRole('button', { name: 'Load more' })).toBeVisible()
  })

  test('keyboard only: choose a rocket by typing its name and load more with Enter', async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
    await expect(page.getByRole('option', { name: 'Falcon Heavy' })).toBeAttached()
    await expect(missions(page)).toHaveCount(3)

    const select = page.getByRole('combobox', { name: 'Rocket' })
    await page.keyboard.press('Tab')
    await expect(select).toBeFocused()
    // Type-ahead selection on a focused native <select>. (Arrow keys behave
    // differently per OS: on macOS they open the option popup instead.)
    await page.keyboard.type('Falcon H')
    await expect(select).toHaveValue('Falcon Heavy')
    await expect(missions(page).first()).toHaveText('ViaSat-3 F3 (ViaSat-3 Asia-Pacific)')

    const loadMore = page.getByRole('button', { name: 'Load more' })
    while (!(await loadMore.evaluate((button) => button === document.activeElement))) {
      await page.keyboard.press('Tab')
    }
    await page.keyboard.press('Enter')
    await expect(missions(page)).toHaveCount(6)
    await expect(loadMore).toBeFocused()

    // The 7th and last Falcon Heavy launch: Load More disappears, and focus
    // moves to the launch just revealed instead of dropping to the page top.
    await page.keyboard.press('Enter')
    await expect(loadMore).toHaveCount(0)
    await expect(missions(page).nth(6)).toBeFocused()
  })

  test('long details are clamped with Show more / Show less; short details have no toggle', async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
    await expect(missions(page)).toHaveCount(3)
    // NROL-77's description is one short sentence: nothing is cut off.
    await expect(page.getByRole('button', { name: 'Show more details for NROL-77' })).toHaveCount(0)

    await page.getByRole('combobox', { name: 'Rocket' }).selectOption('Starship')
    const row = page.getByRole('row', { name: /Flight 12/ })
    const details = row.locator('.details')
    const showMore = row.getByRole('button', { name: 'Show more details for Flight 12' })
    await expect(showMore).toHaveAttribute('aria-expanded', 'false')
    const clampedHeight = await details.evaluate((el) => el.clientHeight)

    await showMore.click()
    const showLess = row.getByRole('button', { name: 'Show less details for Flight 12' })
    await expect(showLess).toHaveAttribute('aria-expanded', 'true')
    const expandedHeight = await details.evaluate((el) => el.clientHeight)
    expect(expandedHeight).toBeGreaterThan(clampedHeight * 2)

    await showLess.click()
    await expect(showMore).toBeVisible()
    expect(await details.evaluate((el) => el.clientHeight)).toBe(clampedHeight)
  })

  test('a broken patch image falls back to the placeholder', async ({ page }) => {
    // Point the first launch's thumbnail at a URL the fake API refuses.
    const p1 = JSON.parse(fixture('launches-spacex-p1')) as { results: { image: { thumbnail_url: string } }[] }
    const first = p1.results[0]
    if (!first) throw new Error('fixture has no launches')
    first.image.thumbnail_url = 'https://images.invalid/broken.jpg'
    await mockApi(page, (url) =>
      url.pathname.endsWith('/launches/') && !url.searchParams.has('offset') && !url.searchParams.has('rocket__configuration__name')
        ? { status: 200, body: JSON.stringify({ ...p1, next: null, results: p1.results.slice(0, 3) }) }
        : undefined,
    )
    await page.goto('/')

    const firstRow = page.getByRole('row', { name: /NROL-77/ })
    await expect(firstRow.getByRole('img', { name: 'No patch available' })).toBeVisible()
    await expect(page.getByRole('img', { name: 'Starlink Group 15-11 patch' })).toBeVisible()
  })

  test('the rocket filter is in the URL: a shared link opens filtered, and selecting updates the URL', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/?rocket=Falcon%20Heavy')

    await expect(page.getByRole('combobox', { name: 'Rocket' })).toHaveValue('Falcon Heavy')
    await expect(missions(page).first()).toHaveText('ViaSat-3 F3 (ViaSat-3 Asia-Pacific)')
    // The very first launches request was already for Falcon Heavy.
    expect(api.launchRequests[0]?.searchParams.get('rocket__configuration__name')).toBe('Falcon Heavy')

    await page.getByRole('combobox', { name: 'Rocket' }).selectOption('Starship')
    await expect(missions(page).first()).toHaveText('Flight 12')
    expect(new URL(page.url()).searchParams.get('rocket')).toBe('Starship')

    // Reloading the (shareable) URL keeps the filter.
    await page.reload()
    await expect(page.getByRole('combobox', { name: 'Rocket' })).toHaveValue('Starship')
    await expect(missions(page).first()).toHaveText('Flight 12')
  })

  test('rate limited: explains HTTP 429, then Retry recovers', async ({ page }) => {
    let rateLimited = true
    await mockApi(page, (url) => {
      if (url.pathname.endsWith('/launches/') && rateLimited) {
        rateLimited = false
        return { status: 429, body: '{"detail":"Request was throttled."}' }
      }
      return undefined
    })
    await page.goto('/')

    const alert = page.getByRole('alert')
    await expect(alert).toContainText("Couldn't load launches.")
    await expect(alert).toContainText('HTTP 429')
    await alert.getByRole('button', { name: 'Retry' }).click()
    await expect(missions(page)).toHaveCount(3)
  })
})

test.describe('tablet (768 × 1024)', () => {
  test.use({ viewport: { width: 768, height: 1024 } })

  test('table fits: neither the page nor the table scrolls sideways', async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
    await expect(missions(page)).toHaveCount(3)

    const region = page.getByRole('region', { name: 'SpaceX launches' })
    expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(false)
    expect(await pageScrollsSideways(page)).toBe(false)
  })
})

test.describe('mobile (375 × 800)', () => {
  test.use({ viewport: { width: 375, height: 800 } })

  test('cards instead of a table; dropdown, Load More and infinite scroll still work', async ({ page }) => {
    const api = await mockApi(page)
    await page.goto('/')

    await expect(page.getByRole('list', { name: 'SpaceX launches' }).getByRole('article')).toHaveCount(3)
    await expect(page.getByRole('table')).toHaveCount(0)
    expect(await pageScrollsSideways(page)).toBe(false)

    await loadPages2To10(page)
    await page.mouse.wheel(0, 40_000)
    await expect(missions(page).nth(30)).toHaveText('Starlink Group 17-26')
    expect(api.launchRequests[10]?.searchParams.get('offset')).toBe('30')

    await page.getByRole('combobox', { name: 'Rocket' }).selectOption('Starship')
    await expect(missions(page)).toHaveText(['Flight 12', 'Flight 13', 'Starlink Group 31-1 (Starship Flight 14)'])
  })
})
