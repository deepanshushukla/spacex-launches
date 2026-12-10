import { afterEach, describe, expect, it, vi } from 'vitest'

const PAGE = { launches: [], next: null }

// sharedCache reads the flag when the module loads, so each test loads a fresh copy.
async function loadSharedCache(flag: string) {
  vi.stubEnv('VITE_PERSIST_LAUNCH_CACHE', flag)
  vi.resetModules()
  return import('./sharedCache')
}

describe('launchPageCache persistence flag (VITE_PERSIST_LAUNCH_CACHE)', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    localStorage.clear()
  })

  it('off (the default): launch pages stay in memory only', async () => {
    const { launchPageCache } = await loadSharedCache('')

    await launchPageCache.fetch('page-1', async () => PAGE)

    expect(localStorage.length).toBe(0)
  })

  it('on: launch pages are saved, and a reload starts with them', async () => {
    const first = await loadSharedCache('true')
    await first.launchPageCache.fetch('page-1', async () => PAGE)
    expect(localStorage.length).toBe(1)

    const afterReload = await loadSharedCache('true')

    expect(afterReload.launchPageCache.peek('page-1')).toEqual(PAGE)
  })

  it('on: the rocket list is still not saved', async () => {
    const { rocketNamesCache } = await loadSharedCache('true')

    await rocketNamesCache.fetch('rockets', async () => ['Falcon 9'])

    expect(localStorage.length).toBe(0)
  })
})
