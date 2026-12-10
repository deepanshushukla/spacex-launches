// App-wide constants. The base URL comes from .env.<mode> (see CLAUDE.md "API host").
const baseUrl = import.meta.env.VITE_API_BASE_URL
if (!baseUrl) {
  throw new Error('VITE_API_BASE_URL is not set. Add it to the .env file for this mode.')
}

export const API_BASE_URL: string = baseUrl

// Launches per API request, which is also one page on screen (SPEC §3: exactly 3).
export const PAGE_SIZE = 3

// Pages 1–10 load with the Load More button; from page 11, infinite scrolling (SPEC §3).
export const MANUAL_PAGE_LIMIT = 10

export const MANUFACTURER = 'SpaceX'

// SPEC amendment A4: when VITE_PERSIST_LAUNCH_CACHE=true, loaded launch pages are
// also saved to localStorage, so a reload shows them at once (then refreshes them).
// Off by default: the spec's cache lives for the app session only.
export const PERSIST_LAUNCH_CACHE = import.meta.env.VITE_PERSIST_LAUNCH_CACHE === 'true'
