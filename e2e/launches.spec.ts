import { expect, test, type Page, type Route } from '@playwright/test'
import { readFileSync } from 'node:fs'

// ---------- Fake API: every non-localhost request is answered here ----------

function fixture(name: string): string {
  return readFileSync(new URL(`../fixtures/${name}.json`, import.meta.url), 'utf8')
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
        const rocket = url.searchParams.get('rocket__configuration__name')
        const offset = url.searchParams.get('offset')
        const name =
          rocket === null && offset === null
            ? 'launches-spacex-p1'
            : rocket === null && offset === '30'
              ? 'launches-spacex-p2'
              : rocket === 'Falcon Heavy'
                ? 'launches-falcon-heavy'
                : rocket === 'Starship'
                  ? 'launches-starship'
                  : null
        if (name) return route.fulfill({ contentType: 'application/json', body: fixture(name) })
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
    expect(api.launchRequests).toHaveLength(1)

    // Page 11: scrolling to the bottom triggers the IntersectionObserver.
    await page.mouse.wheel(0, 20_000)
    await expect(missions(page)).toHaveCount(33)
    await expect(missions(page).nth(30)).toHaveText('Starlink Group 17-26')
    expect(api.launchRequests).toHaveLength(2)
    expect(api.launchRequests[1]?.searchParams.get('offset')).toBe('30')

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

  test('a broken patch image falls back to the placeholder', async ({ page }) => {
    // Point the first launch's thumbnail at a URL the fake API refuses.
    const p1 = JSON.parse(fixture('launches-spacex-p1')) as { results: { image: { thumbnail_url: string } }[] }
    const first = p1.results[0]
    if (!first) throw new Error('fixture has no launches')
    first.image.thumbnail_url = 'https://images.invalid/broken.jpg'
    await mockApi(page, (url) =>
      url.pathname.endsWith('/launches/') && !url.searchParams.has('offset') && !url.searchParams.has('rocket__configuration__name')
        ? { status: 200, body: JSON.stringify(p1) }
        : undefined,
    )
    await page.goto('/')

    const firstRow = page.getByRole('row', { name: /NROL-77/ })
    await expect(firstRow.getByRole('img', { name: 'No patch available' })).toBeVisible()
    await expect(page.getByRole('img', { name: 'Starlink Group 15-11 patch' })).toBeVisible()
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

test.describe('tablet (700 × 900)', () => {
  test.use({ viewport: { width: 700, height: 900 } })

  test('table scrolls sideways inside its own region, not the page', async ({ page }) => {
    await mockApi(page)
    await page.goto('/')
    await expect(missions(page)).toHaveCount(3)

    const region = page.getByRole('region', { name: 'SpaceX launches' })
    expect(await region.evaluate((el) => el.scrollWidth > el.clientWidth)).toBe(true)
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
    await expect(missions(page)).toHaveCount(33)
    expect(api.launchRequests).toHaveLength(2)

    await page.getByRole('combobox', { name: 'Rocket' }).selectOption('Starship')
    await expect(missions(page)).toHaveText(['Flight 12', 'Flight 13', 'Starlink Group 31-1 (Starship Flight 14)'])
  })
})
