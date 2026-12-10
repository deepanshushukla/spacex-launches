// Adds DOM matchers (toBeInTheDocument, toHaveAccessibleName, ...) to Vitest's expect.
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { clearSharedCaches } from '../src/cache/sharedCache/sharedCache'
import { installIntersectionObserver, resetIntersectionObservers } from './intersectionObserver'
import { installMatchMedia, resetViewport } from './matchMedia'

// Pure tests run in the node environment, where there is no window.
const hasDom = typeof window !== 'undefined'
if (hasDom) {
  installMatchMedia()
  installIntersectionObserver()
}

afterEach(() => {
  // We don't enable Vitest globals, so RTL can't register its automatic cleanup.
  // Unmount everything rendered by a test before the next one starts.
  cleanup()
  // The app caches are module singletons; empty them so tests stay independent.
  clearSharedCaches()
  if (hasDom) {
    resetViewport()
    resetIntersectionObservers()
    // The selected rocket lives in the URL (?rocket=…); start every test from a clean URL.
    window.history.replaceState(null, '', '/')
  }
})
