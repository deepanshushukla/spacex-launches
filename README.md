# SpaceX Launch Explorer

React + TypeScript app that lists SpaceX launches from Launch Library 2 (v2.3.0),
with a rocket filter, Load More for pages 1–10, infinite scrolling from page 11,
and a hand-written `cache-and-network` cache. See [SPEC.md](SPEC.md) (including
its amendments) and [PLAN.md](PLAN.md).

New to the project, or not a developer? Start with the plain-language guide:
[docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md).

## Setup

Requires Node.js 22.12 or newer (Vitest's minimum).

```sh
npm ci                                # install exact versions from package-lock.json
npx playwright install chromium       # one-time: the browser the E2E test runs in
npm run dev                           # open the URL Vite prints
```

No API key is needed. The `.env.*` files are committed and only hold public API URLs.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server, against `lldev.thespacedevs.com` (`.env.development`) |
| `npm run test` | Unit and integration tests (Vitest + React Testing Library) |
| `npm run test:e2e` | Playwright end-to-end spec (desktop, tablet, mobile) |
| `npm run build` | Type-check and production build (`.env.production` → `ll.thespacedevs.com`) |
| `npm run lint` | ESLint |

Optional: set `VITE_PERSIST_LAUNCH_CACHE=true` (e.g. in `.env.development.local`) to keep loaded
launch pages in `localStorage` across reloads (SPEC amendment A4). Off by default.

No test calls a real API. Vitest stubs `fetch` with a fake API built on the fixtures
in `/fixtures`, and `.env.test` points at `https://ll.test.invalid`, a host that
never resolves. Playwright intercepts every non-localhost request and answers from
the same fixtures. Both fakes page through the data 3 launches at a time with real
`next` URLs, like the real API.

## Architecture

```
src/
  api/         fetch + validation, no React   http → launches / rockets, guards, errors, types (one folder each)
  domain/      UI-shaped types                 launch.ts (Launch, toLaunch: nested API → flat, null-safe)
  cache/       cache-and-network, no React     queryCache, cacheAndNetwork, cacheKey, sharedCache (one folder each)
  hooks/       React bindings, one folder each useCacheAndNetwork, usePaginatedLaunches, useInfiniteScroll, useMediaQuery, useRocketFromUrl
  components/  UI, one folder per component    LaunchList → LaunchTable | LaunchCards → rows (memo) → LaunchDate, PatchImage, ExpandableText; LoadMore
  utils/       pure helpers                    formatLaunchDate, errorMessage (one folder each)
```

How a page of launches gets on screen:

```
App ─ RocketFilter ◄─ useCacheAndNetwork(rocketNamesCache, fetchSpaceXRocketNames)
 │     selected rocket ⇄ ?rocket=<name> in the URL (useRocketFromUrl), so views can be shared
 └─ <LaunchList key={rocket}>                 a new rocket remounts the list: rows and pagination reset
      ├─ usePaginatedLaunches(rocket)          page 1 on mount; loadMore() requests the API's `next` URL
      │    └─ cacheAndNetwork(launchPageCache, key = normalised URL, fetchLaunchPage)
      │         1. cached page? deliver it synchronously
      │         2. always refetch (identical in-flight requests share one fetch)
      │         3. success → update cache + UI; failure → report, keep cached rows
      ├─ <LoadMore>         button for pages 1–10; from page 10 a scroll sentinel (useInfiniteScroll)
      └─ useMediaQuery      (< 768px → cards, otherwise table)
```

- **Pages.** One page is one API response of 3 launches (`limit=3`), as SPEC §3 asks.
  Page 1 loads on mount, each Load More (pages 2–10) or scroll to the end (page 11
  onward) requests the API's `next` URL, and loading stops when `next` is null.
- **Optional persistence (amendment A4).** With `VITE_PERSIST_LAUNCH_CACHE=true`, the launch
  cache also saves pages to `localStorage` and a reload starts with them; cache-and-network
  still refreshes them. It lives entirely in `QueryCache` (validated on load, versioned key,
  storage errors fall back to memory), so no hook or component knows about it.
- **Cache keys** are request URLs with sorted query parameters. The URL already
  contains the rocket filter, `limit` and offset, so different filters and pages
  get different entries. Sorting makes the URL we build and the API's `next` URL agree.
- **Stale responses** cannot overwrite newer results: changing the rocket remounts
  `LaunchList`; the old list's `mountedRef` is then false, so its late responses are ignored.
  A request still completes and fills the cache for the next reader.
- **Duplicate requests** are blocked two ways: Load More and the scroll observer
  are inactive while a page loads, and the cache shares identical in-flight
  requests (this also makes Strict Mode's double mount send one request).

## Trade-offs and known limitations

- **One request per page on a rate-limited API.** Production allows 15 anonymous
  requests per hour; every page (and every refresh of a cached page) is a request,
  so heavy browsing can reach HTTP 429, which the app explains with a Retry button.
  Amendment A1 (fetch 30, show 3) avoided this but was withdrawn as unnecessary
  complexity.
- **No prefetching.** A page is requested only when needed, so a short spinner shows
  on each Load More; prefetching would spend requests on pages nobody sees.
- **Offset pagination + background refresh.** If launches shift between requests,
  a page can overlap its neighbour (handled: rows are deduplicated by `id`) or skip
  a launch (not detectable with offset pagination).
- **Cache never expires** (in memory, or in `localStorage` when A4 is on) and every read refreshes, as the spec asks. A short
  freshness window would save requests when flipping between filters.
- **Layout switch in JavaScript** (`matchMedia`) rather than CSS only, so unit tests
  can check it; Playwright checks the real CSS at 375, 768 and 1280 px.
- **Rocket list failure has no Retry.** "All Rockets" still works; reload to retry.

## Decision log

Decisions the spec does not settle, made during implementation (see PLAN.md §1
for every question and its answer):

| Area | Decision |
|---|---|
| API | 3 launches per request (`limit=3`), following the API's `next` URL. API's default order. Normal response mode. Hand-written runtime guards, no schema library. |
| Environments | `VITE_API_BASE_URL`: lldev in development, `ll.thespacedevs.com` in production, unresolvable `ll.test.invalid` in tests. |
| Errors | One `ApiError` with a `kind`; separate copy for 429, 5xx and network; Retry button, no automatic retry. A cancelled request is not an error. |
| Rocket filter | Kept in the URL as `?rocket=<name>` (A5): shared links open filtered; unknown names fall back to All Rockets; `replaceState`, so no history entries. One option per configuration name (13 configurations → 6 names), retired rockets included, A–Z after "All Rockets". Follow `next` with `limit=100`. |
| Pagination | Filter change = remount via `key`. Re-selecting a filter starts at page 1 from its cached page 1. Refreshed pages replace old ones in place; first occurrence of an `id` wins. |
| Infinite scroll | Load More for pages 1–10; the sentinel takes over once page 10 is shown, with a 200 px preload margin. No fallback button. No end-of-list message. |
| Cache | One typed `QueryCache` per value type. A subscriber leaving never cancels a shared request. Results of requests started before `clear()` are dropped. Optional `localStorage` persistence for launch pages only (A4, off by default). |
| UI | Dates in the user's locale and time zone, with the zone shown; detail follows `net_precision`. Fallbacks: "Unknown mission", "—", "Date TBD", "No details available.", placeholder image. Details clamped to 3 lines with Show more / Show less when cut off (amendment A2). Cards below 768 px (amendment A3); the table fits from 768 px. |
| Accessibility | Native `<select>` and `<button>`s; Load More uses `aria-disabled` while busy so it keeps focus; mission name is the row header; "Show more details for <mission>" names its launch; a live region announces "Showing N launches.". When the last Load More press removes the button, focus is not moved (kept simple on purpose). |
| Performance | Rows and cards are memoised; launch objects keep their identity across renders, so appending renders only the new rows. |
| Tests | Fixtures captured from lldev; the fake APIs page through them. No live API in any test. Keyboard selection in Playwright uses type-ahead because arrow-key behaviour on a native `<select>` differs per OS. |

## SPEC §8 test coverage

Every item in SPEC §8 maps to at least one named test. File paths are relative to `src/`
unless they start with `e2e/`.

### API

| SPEC item | Test |
|---|---|
| Successful response | `api/launches/launches.test.ts` › maps a successful response to launches plus the next URL |
| Network failure | `api/http/http.test.ts` › throws a network ApiError when fetch itself fails; `api/launches/launches.test.ts` › propagates a network failure as a network ApiError |
| Invalid response | `api/http/http.test.ts` › throws an invalid-response ApiError when the body is not JSON; `api/launches/launches.test.ts` › throws an invalid-response ApiError for … (6 shapes) |
| HTTP 429 | `api/http/http.test.ts` › throws a rate-limit ApiError on HTTP 429; `api/launches/launches.test.ts` › propagates HTTP 429 as a rate-limit ApiError |
| Empty results | `api/launches/launches.test.ts` › returns an empty list for empty results |
| Missing nested properties | `api/launches/launches.test.ts` › maps missing nested properties to nulls instead of throwing; `domain/launch.test.ts` › returns nulls when nested objects are null or missing (+ 4 more) |

### Cache

| SPEC item | Test |
|---|---|
| Cache hit | `cache/queryCache/queryCache.test.ts` › cache hit: peek returns the stored value without calling anything |
| Cache miss | `cache/queryCache/queryCache.test.ts` › cache miss: fetch calls the fetcher and stores the result; `cache/cacheAndNetwork/cacheAndNetwork.test.ts` › cache miss: emits nothing until the network responds, then emits network data |
| Cached data displayed before network response | `cache/cacheAndNetwork/cacheAndNetwork.test.ts` › cache hit: emits cached data synchronously, before the network responds; `hooks/useCacheAndNetwork/useCacheAndNetwork.test.tsx` › cache hit: shows cached data on the first render while refreshing; `App.test.tsx` › shows a previously selected rocket from cache immediately when re-selected, then refreshes it |
| Fresh network data updates the cache | `cache/cacheAndNetwork/cacheAndNetwork.test.ts` › fresh network data updates the cache and is emitted after the cached data |
| Failed refresh retains cached data | `cache/cacheAndNetwork/cacheAndNetwork.test.ts` › a failed refresh reports the error and keeps the cached data; `components/LaunchList/LaunchList.test.tsx` › keeps cached launches and shows a notice when the background refresh fails |
| Different filters create different cache entries | `cache/cacheAndNetwork/cacheAndNetwork.test.ts` › different rocket filters create different cache entries; `cache/cacheKey/cacheKey.test.ts` › gives different keys for different rocket filters |
| Different pagination pages create different cache entries | `cache/cacheAndNetwork/cacheAndNetwork.test.ts` › different pagination URLs create different cache entries; `cache/cacheKey/cacheKey.test.ts` › gives different keys for different pagination URLs |
| Concurrent identical requests are deduplicated | `cache/queryCache/queryCache.test.ts` › concurrent identical requests share one fetcher call and one result; `cache/cacheAndNetwork/cacheAndNetwork.test.ts` › dedupes concurrent identical requests: one network call, every subscriber gets the result |

### Pagination

| SPEC item | Test |
|---|---|
| Initial page loading | `components/LaunchList/LaunchList.test.tsx` › fetches page 1 (3 launches) automatically |
| Loading additional pages | `components/LaunchList/LaunchList.test.tsx` › Load more requests the API's next URL verbatim and appends that page; loads pages 2–10 with one request per Load more, keeping earlier rows |
| Transition from page 10 to page 11 | `components/LaunchList/LaunchList.test.tsx` › replaces Load more with infinite scrolling once page 10 is shown; page 11 loads when the sentinel scrolls into view, with exactly one request; `e2e/launches.spec.ts` › browse: table, Load More to page 10, infinite scroll from page 11, then filter |
| Infinite scrolling | `hooks/useInfiniteScroll/useInfiniteScroll.test.tsx` (8 tests); `components/LaunchList/LaunchList.test.tsx` › keeps loading one page per scroll until next is null, then stops observing |
| End of available results | `components/LaunchList/LaunchList.test.tsx` › hides Load more when next is null (7 launches → pages of 3, 3, 1); keeps loading one page per scroll until next is null, then stops observing |
| Duplicate request prevention | `components/LaunchList/LaunchList.test.tsx` › ignores Load more clicks while the next page is loading; stops observing while a page loads, so repeated scrolling sends no duplicate request; makes one request under Strict Mode double mounting |
| Duplicate record prevention | `components/LaunchList/LaunchList.test.tsx` › shows a launch only once when it appears on two pages |

### Filtering

| SPEC item | Test |
|---|---|
| Dropdown options | `components/RocketFilter/RocketFilter.test.tsx` › lists All Rockets first, then every rocket it is given; `api/rockets/rockets.test.ts` › returns each rocket name once, sorted alphabetically; `App.test.tsx` › fills the rocket dropdown from the launcher configurations API |
| Selecting a rocket | `components/RocketFilter/RocketFilter.test.tsx` › calls onChange with the rocket name when a rocket is selected; `App.test.tsx` › selecting a rocket resets to page 1 and fetches that rocket |
| Switching back to All Rockets | `components/RocketFilter/RocketFilter.test.tsx` › calls onChange with null when switching back to All Rockets; `App.test.tsx` › switching back to All Rockets shows its cached first page immediately, then refreshes |
| Pagination reset | `App.test.tsx` › selecting a rocket resets to page 1 and fetches that rocket; changing the rocket during infinite scrolling returns to Load more and drops the old observer |
| Switching filters during an active request | `App.test.tsx` › a slow response for the previous rocket never replaces the new rocket’s launches |
| Cached results for previously selected filters | `App.test.tsx` › shows a previously selected rocket from cache immediately when re-selected, then refreshes it; switching back to All Rockets shows its cached first page immediately, then refreshes |

### UI

| SPEC item | Test |
|---|---|
| Loading state | `components/LaunchList/LaunchList.test.tsx` › fetches page 1 (3 launches) automatically (asserts "Loading launches"); ignores Load more clicks while the next page is loading (asserts "Loading more launches"); `App.test.tsx` › fills the rocket dropdown … (asserts "Loading rockets…") |
| Error state | `components/LaunchList/LaunchList.test.tsx` › explains an HTTP 429 / 503 on the first load; explains a network failure on the first load; shows an error with Retry when page 1 fails, and Retry loads it; `e2e/launches.spec.ts` › rate limited: explains HTTP 429, then Retry recovers |
| Empty state | `components/LaunchList/LaunchList.test.tsx` › shows an empty message when the filter has no launches; uses a different empty message for All Rockets |
| Missing image fallback | `components/PatchImage/PatchImage.test.tsx` › shows a placeholder when there is no image URL; swaps to the placeholder when the image fails to load; `App.test.tsx` › renders fallbacks when the API omits mission, rocket, image, details and date; `e2e/launches.spec.ts` › a broken patch image falls back to the placeholder |
| Responsive layouts | `components/LaunchList/LaunchList.test.tsx` › shows a table on desktop; shows cards instead of a table on a 375px-wide phone screen; shows the table from 768px (tablet); keeps the loaded launches when the layout changes size; `e2e/launches.spec.ts` › tablet: table fits: neither the page nor the table scrolls sideways; mobile: cards instead of a table … |
| Keyboard accessibility | `components/RocketFilter/RocketFilter.test.tsx` › is reachable with the Tab key and has a visible label; `components/LaunchList/LaunchList.test.tsx` › Load more works from the keyboard (Tab to it, then Enter or Space); `components/ExpandableText/ExpandableText.test.tsx` › works from the keyboard; `e2e/launches.spec.ts` › keyboard only: choose a rocket by typing its name and load more with Enter |

### Amendment A2 (expandable details)

| Requirement | Test |
|---|---|
| Toggle only when text is cut off | `components/ExpandableText/ExpandableText.test.tsx` › shows short text without a toggle; offers "Show more" when the text is cut off, naming the launch for screen readers; `e2e/launches.spec.ts` › long details are clamped with Show more / Show less; short details have no toggle |
| Show more / Show less | `components/ExpandableText/ExpandableText.test.tsx` › shows the full text on "Show more" and collapses again on "Show less"; points the toggle at the text it controls |

### Amendment A4 (optional persistent launch cache)

| Requirement | Test |
|---|---|
| Saved, and restored by a new instance (reload) | `cache/queryCache/queryCache.test.ts` › saves successful results to storage; a new cache instance (e.g. after a page reload) starts with the saved entries |
| Untrusted saved data | `cache/queryCache/queryCache.test.ts` › skips saved entries that fail validation and keeps the valid ones; starts empty when the saved data is not JSON; `api/launches/launches.test.ts` › rejects a launch missing a field (older saved format) |
| Storage failures | `cache/queryCache/queryCache.test.ts` › keeps working in memory when storage throws (full or blocked) |
| Flag off by default; only launches saved | `cache/sharedCache/sharedCache.test.ts` › off (the default): launch pages stay in memory only; on: launch pages are saved, and a reload starts with them; on: the rocket list is still not saved |

### Amendment A5 (rocket filter in the URL)

| Requirement | Test |
|---|---|
| Shared link opens filtered | `App.test.tsx` › a shared link (?rocket=Starship) opens with that rocket selected and its launches; `e2e/launches.spec.ts` › the rocket filter is in the URL: a shared link opens filtered, and selecting updates the URL |
| Selecting updates the URL | `hooks/useRocketFromUrl/useRocketFromUrl.test.tsx` › writes the selected rocket to the URL, and removes it for All Rockets; keeps other query parameters and the path untouched; does not add browser history entries when the filter changes |
| Unknown rocket | `hooks/useRocketFromUrl/useRocketFromUrl.test.tsx` › falls back to All Rockets, and cleans the URL, when the rocket does not exist; `App.test.tsx` › a link naming an unknown rocket falls back to All Rockets once the rocket list loads |
| Dropdown shows a linked rocket before the list loads | `components/RocketFilter/RocketFilter.test.tsx` › still shows the selected rocket (e.g. from a shared link while the list is loading or failed) |
