import { isLaunchPageValue, type LaunchPage } from '../../api/launches/launches'
import { PERSIST_LAUNCH_CACHE } from '../../config'
import { QueryCache } from '../queryCache/queryCache'

// The app-wide caches. They are module-level singletons, so every component
// instance shares them for the whole session (SPEC §5).
// One cache per value type keeps them fully typed without casts.

// Bump the version when the saved shape changes, so old data is simply ignored.
const LAUNCH_STORAGE_KEY = 'spacex-launch-explorer:launch-pages:v1'

export const launchPageCache = new QueryCache<LaunchPage>(
  PERSIST_LAUNCH_CACHE ? { storageKey: LAUNCH_STORAGE_KEY, isValid: isLaunchPageValue } : undefined,
)
export const rocketNamesCache = new QueryCache<string[]>()

// Tests call this between cases so one test's data never leaks into the next.
export function clearSharedCaches(): void {
  launchPageCache.clear()
  rocketNamesCache.clear()
}
