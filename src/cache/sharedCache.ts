import type { LaunchBatch } from '../api/launches'
import { QueryCache } from './queryCache'

// The app-wide caches. They are module-level singletons, so every component
// instance shares them for the whole session (SPEC §5).
// One cache per value type keeps them fully typed without casts.
export const launchBatchCache = new QueryCache<LaunchBatch>()
export const rocketNamesCache = new QueryCache<string[]>()

// Tests call this between cases so one test's data never leaks into the next.
export function clearSharedCaches(): void {
  launchBatchCache.clear()
  rocketNamesCache.clear()
}
