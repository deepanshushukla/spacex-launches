// Adds DOM matchers (toBeInTheDocument, toHaveAccessibleName, ...) to Vitest's expect.
import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// We don't enable Vitest globals, so RTL can't register its automatic cleanup.
// Unmount everything rendered by a test before the next one starts.
afterEach(() => {
  cleanup()
})
