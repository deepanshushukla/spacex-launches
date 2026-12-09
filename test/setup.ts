// Adds DOM matchers (toBeInTheDocument, toHaveAccessibleName, ...) to Vitest's expect.
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'
import { clearSharedCaches } from '../src/cache/sharedCache'

afterEach(() => {
  // We don't enable Vitest globals, so RTL can't register its automatic cleanup.
  // Unmount everything rendered by a test before the next one starts.
  cleanup()
  // The app caches are module singletons; empty them so tests stay independent.
  clearSharedCaches()
})
