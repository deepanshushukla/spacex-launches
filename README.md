# SpaceX Launch Explorer

React + TypeScript app that lists SpaceX launches from Launch Library 2 (v2.3.0),
with a rocket filter, Load More for pages 1–10, infinite scrolling from page 11,
and a hand-written `cache-and-network` cache. See [SPEC.md](SPEC.md) (including
amendment A1: fetch batches of 30, show pages of 3) and [PLAN.md](PLAN.md).

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server, against `lldev.thespacedevs.com` (`.env.development`) |
| `npm run test` | Unit and integration tests (Vitest + React Testing Library) |
| `npm run test:e2e` | Playwright end-to-end spec (desktop, tablet, mobile) |
| `npm run build` | Type-check and production build (`.env.production` → `ll.thespacedevs.com`) |
| `npm run lint` | ESLint |

No test calls a real API. Vitest stubs `fetch` with fixtures from `/fixtures`, and
`.env.test` points at `https://ll.test.invalid`, a host that never resolves.
Playwright intercepts every non-localhost request and answers from the same fixtures.

## SPEC §8 test coverage

Every item in SPEC §8 maps to at least one named test. File paths are relative to `src/`
unless they start with `e2e/`.

### API

| SPEC item | Test |
|---|---|
| Successful response | `api/launches.test.ts` › maps a successful response to launches plus the next URL |
| Network failure | `api/http.test.ts` › throws a network ApiError when fetch itself fails; `api/launches.test.ts` › propagates a network failure as a network ApiError |
| Invalid response | `api/http.test.ts` › throws an invalid-response ApiError when the body is not JSON; `api/launches.test.ts` › throws an invalid-response ApiError for … (6 shapes) |
| HTTP 429 | `api/http.test.ts` › throws a rate-limit ApiError on HTTP 429; `api/launches.test.ts` › propagates HTTP 429 as a rate-limit ApiError |
| Empty results | `api/launches.test.ts` › returns an empty list for empty results |
| Missing nested properties | `api/launches.test.ts` › maps missing nested properties to nulls instead of throwing; `domain/launch.test.ts` › returns nulls when nested objects are null or missing (+ 4 more) |

### Cache

| SPEC item | Test |
|---|---|
| Cache hit | `cache/queryCache.test.ts` › cache hit: peek returns the stored value without calling anything |
| Cache miss | `cache/queryCache.test.ts` › cache miss: fetch calls the fetcher and stores the result; `cache/cacheAndNetwork.test.ts` › cache miss: emits nothing until the network responds, then emits network data |
| Cached data displayed before network response | `cache/cacheAndNetwork.test.ts` › cache hit: emits cached data synchronously, before the network responds; `hooks/useCacheAndNetwork.test.tsx` › cache hit: shows cached data on the first render while refreshing; `App.test.tsx` › shows a previously selected rocket from cache immediately when re-selected, then refreshes it |
| Fresh network data updates the cache | `cache/cacheAndNetwork.test.ts` › fresh network data updates the cache and is emitted after the cached data |
| Failed refresh retains cached data | `cache/cacheAndNetwork.test.ts` › a failed refresh reports the error and keeps the cached data; `components/LaunchList.test.tsx` › keeps cached launches and shows a notice when the background refresh fails |
| Different filters create different cache entries | `cache/cacheAndNetwork.test.ts` › different rocket filters create different cache entries; `cache/cacheKey.test.ts` › gives different keys for different rocket filters |
| Different pagination pages create different cache entries | `cache/cacheAndNetwork.test.ts` › different pagination URLs create different cache entries; `cache/cacheKey.test.ts` › gives different keys for different pagination URLs |
| Concurrent identical requests are deduplicated | `cache/queryCache.test.ts` › concurrent identical requests share one fetcher call and one result; `cache/cacheAndNetwork.test.ts` › dedupes concurrent identical requests: one network call, every subscriber gets the result |

### Pagination

| SPEC item | Test |
|---|---|
| Initial page loading | `components/LaunchList.test.tsx` › fetches the first batch automatically and shows the first 3 launches |
| Loading additional pages | `components/LaunchList.test.tsx` › Load more appends the next 3 launches from memory, without a network request; serves pages 2–10 from the first batch: 30 launches, still one request |
| Transition from page 10 to page 11 | `components/LaunchList.test.tsx` › replaces Load more with infinite scrolling once page 10 is shown; page 11 loads when the sentinel scrolls into view, with exactly one request; `e2e/launches.spec.ts` › browse: table, Load More to page 10, infinite scroll from page 11, then filter |
| Infinite scrolling | `hooks/useInfiniteScroll.test.tsx` (8 tests); `components/LaunchList.test.tsx` › pages 12–20 come from batch 2 in memory: no further requests |
| End of available results | `components/LaunchList.test.tsx` › hides Load more once every launch is shown and next is null (7 launches → 3, 3, 1); stops when every launch is shown and next is null |
| Duplicate request prevention | `components/LaunchList.test.tsx` › stops observing while a batch loads, so repeated scrolling sends no duplicate request; makes one request under Strict Mode double mounting |
| Duplicate record prevention | `components/LaunchList.test.tsx` › shows a launch only once when it appears in two batches |

### Filtering

| SPEC item | Test |
|---|---|
| Dropdown options | `components/RocketFilter.test.tsx` › lists All Rockets first, then every rocket it is given; `api/rockets.test.ts` › returns each rocket name once, sorted alphabetically; `App.test.tsx` › fills the rocket dropdown from the launcher configurations API |
| Selecting a rocket | `components/RocketFilter.test.tsx` › calls onChange with the rocket name when a rocket is selected; `App.test.tsx` › selecting a rocket resets to page 1 and fetches that rocket |
| Switching back to All Rockets | `components/RocketFilter.test.tsx` › calls onChange with null when switching back to All Rockets; `App.test.tsx` › switching back to All Rockets shows its cached first page immediately, then refreshes |
| Pagination reset | `App.test.tsx` › selecting a rocket resets to page 1 and fetches that rocket; changing the rocket during infinite scrolling returns to Load more and drops the old observer |
| Switching filters during an active request | `App.test.tsx` › a slow response for the previous rocket never replaces the new rocket’s launches |
| Cached results for previously selected filters | `App.test.tsx` › shows a previously selected rocket from cache immediately when re-selected, then refreshes it; switching back to All Rockets shows its cached first page immediately, then refreshes |

### UI

| SPEC item | Test |
|---|---|
| Loading state | `components/LaunchList.test.tsx` › fetches the first batch automatically and shows the first 3 launches (asserts "Loading launches"); `App.test.tsx` › fills the rocket dropdown … (asserts "Loading rockets…") |
| Error state | `components/LaunchList.test.tsx` › explains an HTTP 429 / 503 on the first load; explains a network failure on the first load; shows an error with Retry when the first batch fails, and Retry loads it; `e2e/launches.spec.ts` › rate limited: explains HTTP 429, then Retry recovers |
| Empty state | `components/LaunchList.test.tsx` › shows an empty message when the filter has no launches; uses a different empty message for All Rockets |
| Missing image fallback | `components/PatchImage.test.tsx` › shows a placeholder when there is no image URL; swaps to the placeholder when the image fails to load; `App.test.tsx` › renders fallbacks when the API omits mission, rocket, image, details and date; `e2e/launches.spec.ts` › a broken patch image falls back to the placeholder |
| Responsive layouts | `components/LaunchList.test.tsx` › shows a table on desktop; shows cards instead of a table on mobile; keeps the revealed launches when the layout changes size; `e2e/launches.spec.ts` › tablet: table scrolls sideways inside its own region, not the page; mobile: cards instead of a table … |
| Keyboard accessibility | `components/RocketFilter.test.tsx` › is reachable with the Tab key and has a visible label; `components/LaunchList.test.tsx` › Load more works from the keyboard (Tab to it, then Enter or Space); `e2e/launches.spec.ts` › keyboard only: choose a rocket by typing its name and load more with Enter |
