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

## Architecture

```
src/
  api/         fetch + validation, no React   http.ts → launches.ts / rockets.ts, guards.ts, errors.ts
  domain/      UI-shaped types                 launch.ts (Launch, toLaunch: nested API → flat, null-safe)
  cache/       cache-and-network, no React     queryCache.ts, cacheAndNetwork.ts, cacheKey.ts, sharedCache.ts
  hooks/       React bindings                  useCacheAndNetwork, usePaginatedLaunches, useInfiniteScroll, useMediaQuery
  components/  UI                              LaunchList → LaunchTable | LaunchCards → rows (memo) → LaunchDate, PatchImage
  utils/       pure helpers                    formatLaunchDate, errorMessage
```

How a page of launches gets on screen:

```
App ─ RocketFilter ◄─ useCacheAndNetwork(rocketNamesCache, fetchSpaceXRocketNames)
 └─ <LaunchList key={rocket}>                 a new rocket remounts the list: rows and pagination reset
      ├─ usePaginatedLaunches(rocket)
      │    └─ cacheAndNetwork(launchBatchCache, key = normalised URL, fetchLaunchBatch)
      │         1. cached batch? deliver it synchronously
      │         2. always refetch (identical in-flight requests share one fetch)
      │         3. success → update cache + UI; failure → report, keep cached rows
      ├─ useInfiniteScroll  (sentinel after the last row, from page 10 onward)
      └─ useMediaQuery      (< 640px → cards, otherwise table)
```

- **Batches and pages (SPEC amendment A1).** The API is asked for 30 launches per
  request; the UI reveals 3 per page. Pages 1–10 come from the first request, so
  the second request happens exactly at the page 10 → 11 boundary where infinite
  scrolling starts. The production API allows 15 anonymous requests per hour, and
  this cuts requests about tenfold.
- **Cache keys** are request URLs with sorted query parameters. The URL already
  contains the rocket filter, batch size and offset, so different filters and
  pages get different entries. Sorting makes the URL we build and the API's `next`
  URL agree.
- **Stale responses** cannot overwrite newer results: changing the rocket remounts
  `LaunchList`, and unmounting unsubscribes every request of the old filter.
  A request still completes and fills the cache for the next reader.
- **Duplicate requests** are blocked three ways: each list skips URLs it already
  requested, the observer is off while a batch loads, and the cache shares
  identical in-flight requests (this also makes Strict Mode's double mount send one
  request).

## Trade-offs and known limitations

- **First load is heavy.** A 30-launch batch in the API's normal mode is ≈ 400 KB
  (list mode would be smaller but omits `mission`). On lldev this took 5–8 s.
  Accepted in exchange for the request budget.
- **No prefetching.** Batch 2 is requested only when page 11 is needed, so a spinner
  shows briefly there; prefetching would spend rate-limited requests the user may
  never need.
- **Offset pagination + background refresh.** If launches shift between requests,
  a batch can overlap its neighbour (handled: rows are deduplicated by `id`) or
  skip a launch (not detectable with offset pagination).
- **Cache never expires** and every read refreshes, as the spec asks. A short
  freshness window would save requests when flipping between filters.
- **Layout switch in JavaScript** (`matchMedia`) rather than CSS only, so unit tests
  can check it; Playwright checks the real CSS at 375, 700 and 1280 px.
- **Rocket list failure has no Retry.** "All Rockets" still works; reload to retry.
- **Load More's loading state is nearly unreachable** since pages 1–10 always come
  from the first batch; it is kept as a safeguard for when deduplication leaves
  fewer than 30 launches.

## Decision log

Decisions the spec does not settle, made during implementation (see PLAN.md §1
for the original questions and defaults):

| Area | Decision |
|---|---|
| API | Batches of 30, pages of 3 (amendment A1). API's default order. Normal response mode. Hand-written runtime guards, no schema library. |
| Environments | `VITE_API_BASE_URL`: lldev in development, `ll.thespacedevs.com` in production, unresolvable `ll.test.invalid` in tests. |
| Errors | One `ApiError` with a `kind`; separate copy for 429, 5xx and network; Retry button, no automatic retry. A cancelled request is not an error. |
| Rocket filter | One option per configuration name (13 configurations → 6 names), retired rockets included, A–Z after "All Rockets". Follow `next` with `limit=100`. |
| Pagination | Filter change = remount via `key`. Re-selecting a filter starts at page 1 from its cached first batch. Refreshed batches replace old ones in place; first occurrence of an `id` wins. |
| Infinite scroll | Load More for pages 1–10; the sentinel takes over once page 10 is shown, with a 200 px preload margin. No fallback button. No end-of-list message. |
| Cache | One typed `QueryCache` per value type. A subscriber leaving never cancels a shared request. Results of requests started before `clear()` are dropped. |
| UI | Dates in the user's locale and time zone, with the zone shown; detail follows `net_precision`. Fallbacks: "Unknown mission", "—", "Date TBD", "No details available.", placeholder image. Details clamped to 3 lines. Cards below 640 px; table scrolls sideways inside its own region below 760 px. |
| Accessibility | Native `<select>` and `<button>`s; Load More uses `aria-disabled` while busy so it keeps focus; mission name is the row header; a live region announces "Showing N launches."; focus moves to the first new launch when the pressed button disappears. |
| Performance | Rows and cards are memoised; launch objects keep their identity across renders, so appending renders only the new rows. |
| Tests | Fixtures captured from lldev; no live API in any test. Keyboard selection in Playwright uses type-ahead because arrow-key behaviour on a native `<select>` differs per OS. |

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
