# SpaceX Launch Explorer — Plan, Decisions, Dependencies, Pushback

> **Status: complete.** All 9 phases are implemented and committed; every question in §1 is answered.
> Later changes (2026-12-10): SPEC amendment A1 (batches of 30) was **withdrawn**, so the app fetches 3 launches
> per request as originally specified; A2 added Show more / Show less for details; A3 moved the card breakpoint to 768px;
> A4 added an optional persistent launch cache (`VITE_PERSIST_LAUNCH_CACHE=true`, off by default). Components, hooks,
> api, cache and utils modules
> each live in their own folder; LoadMore renders the button or the scroll sentinel; A5 keeps the rocket filter in
> the URL (`?rocket=<name>`) so filtered views can be shared.
> For a plain-language tour of the app, see [docs/HOW-IT-WORKS.md](docs/HOW-IT-WORKS.md).

## Context
Take-home: React + TS app listing SpaceX launches from Launch Library 2 (v2.3.0) with rocket filter,
Load More → infinite scroll at page 11, and a hand-written `cache-and-network` cache (the graded core).
When this plan was written the repo was a Vite scaffold plus two fixtures; the sections below record what was
found, decided and built.

### What I found in the repo (read-only inspection)
- **`fixtures/launches-page1.json` was captured with the wrong query.** Its `next` is
  `…/launches/?limit=30&manufacturer__name=SpaceX&offset=30`: `limit=30` (not 3) and `manufacturer__name`
  (not `rocket__configuration__manufacturer__name`), which the API silently ignored. 30 results, most are
  **not SpaceX** (Long March, Electron, Ariane 62, H3, Soyuz…). `count: 435`.
- **`fixtures/launches-page2.json` is truncated at exactly 8192 bytes** → invalid JSON (looks like a pipe-buffer cut).
- No `launcher_configurations` fixture, no fixture with null mission / null image / empty results / last page.
- Verified field names (normal mode): `id` (uuid), `net` (ISO UTC), `net_precision.name` (Minute/Second seen;
  API also has Hour/Day/Month/Quarter…), `mission.{name,description}`, `rocket.configuration.{id,name,full_name,variant}`
  (`name` = "Falcon 9", `full_name` = "Falcon 9 Block 5"), `image.{image_url,thumbnail_url}`. `rocket.configuration`
  has **no** `manufacturer` in this response mode.
- `package.json` has **React 19.3**, CLAUDE.md says React 18. `tsconfig.app.json` has **no `"strict": true`**.
- `vite.config.ts` has no env/base-URL config; no `test`, `test:e2e` scripts yet.

### Fixtures — FIXED (2026-12-10, re-captured from lldev with the SPEC's params)
Old `launches-page1.json` / `launches-page2.json` deleted (staged). New files in `fixtures/`:

| File | Source | count / results / next |
|---|---|---|
| `launches-spacex-p1.json` | `/launches/?limit=30&rocket__configuration__manufacturer__name=SpaceX` | 194 / 30 / yes |
| `launches-spacex-p2.json` | p1's `next` | 194 / 30 / yes |
| `launches-falcon-heavy.json` | p1 query + `rocket__configuration__name=Falcon Heavy` — **end of results** | 7 / 7 / null |
| `launches-starship.json` | `rocket__configuration__name=Starship` | 7 / 7 / null |
| `launches-empty.json` | `rocket__configuration__name=Falcon 1` (real empty result) | 0 / 0 / null |
| `launcher-configurations-spacex.json` | `/launcher_configurations/?manufacturer__name=SpaceX&limit=100` | 13 / 13 / null |
| `launches-missing-fields.json` | **hand-made** from spacex-p1: #1 `mission: null`; #2 `rocket: null`, `image: null`; #3 `mission.description: null`, `net: null`, broken `thumbnail_url` | 3 / 3 / null |

New facts from the capture:
- 13 configurations → only **6 distinct names** (Falcon 1, Falcon 9 ×5 variants, Falcon Heavy, Starship ×4,
  Starship Prototype, Super Heavy Prototype). Confirms Q8: dedupe by name.
- **Falcon 1 has zero launches** on lldev — some dropdown options will always show the "no matching records" state.
- The API **re-orders and re-encodes** params in `next` (`limit, offset, manufacturer, name`; space → `+`), so the
  page-1 URL I build and the API's URLs differ in shape → cache keys must be normalized (Q22).
- Invalid-JSON / wrong-shape / 429 / 5xx cases will be inlined in tests via the fetch mock, not stored as files.
- Captured at `limit=30`. Since A1 was withdrawn, tests do not use them as single responses: the fake API
  (`test/fixtureApi.ts`, and its twin in `e2e/`) pages through them 3 at a time with real `next` URLs.

### SPEC amendment A1 — withdrawn
A1 split the API request size (30) from the page size (3) because the production API allows 15 anonymous
requests per hour (verified via `GET /2.3.0/api-throttle/`). It was withdrawn on 2026-12-10: 3 launches per
request did not hit the limit in practice and keeps the code simpler (one page = one API response, no
"reveal from memory"). The risk is recorded in the README's trade-offs: on production, every page costs a
request, so heavy browsing can still reach HTTP 429, which the app handles with a message and Retry.

---

## 1. Questions — answered

All questions are closed. The proposed defaults were accepted as the answers (2026-12-10). Each answer
below describes what was built. Numbers are kept stable because commits and the README refer to them.

**API & environment**
1. **Which API host?** `VITE_API_BASE_URL` per environment: `.env.development` → lldev, `.env.production` →
   `ll.thespacedevs.com` (SPEC), `.env.test` → `ll.test.invalid` (never resolves, so tests can't hit a real API).
2. **Fixtures: full or trimmed?** Full, real API responses. The guards ignore fields we don't use.
3. **Ordering?** The API's default order. No extra `ordering` parameter.
4. **Response mode?** Normal mode, because list mode drops `mission`. Cost: ≈ 40 KB per 3-launch page.
5. **HTTP 429?** A message that names the rate limit plus a Retry button. No automatic retry.
6. **5xx / network errors?** Same: a message plus Retry. Rows already on screen stay.
7. **Invalid responses?** Hand-written runtime guards (`api/guards.ts`). No `zod`.

**Rocket dropdown**
8. **Duplicate names?** One option per name: 13 configurations become 6 options. "Falcon 9" matches all its variants.
9. **Retired rockets?** Included (e.g. Falcon 1, which shows the "no launches" message).
10. **Paginated configurations?** Follow `next` until null, with `limit=100`. One request in practice, and it stops
    if a `next` URL repeats.
11. **Manufacturer and rocket params together?** Yes, both are always sent.
12. **Rocket list cached?** Yes, cache-and-network, in its own typed cache instance (`rocketNamesCache`).
13. **Rocket list fails?** The dropdown keeps "All Rockets", an inline error shows, and launches still load.
14. **Option order?** "All Rockets" first, then A–Z.

**Pagination**
15. **Pages 1–10 vs 11+?** Page 1 loads automatically. Each of 9 Load More clicks requests the API's `next` URL
    for pages 2–10. Then the button gives way to infinite scrolling: each scroll to the end requests one more page.
16. **Page counter per filter?** Yes. Changing the rocket remounts the list (`key={rocket}`), resetting to page 1.
17. **Fallback Load More in infinite mode?** No. The observer is recreated after each reveal, so a tall screen keeps
    filling until the marker is off-screen.
18. **A page fails?** Retry requests the same `next` URL. Rows already shown stay.
19. **A refresh returns different rows?** The page is replaced in place and the newest `next` is used. Launches
    are deduplicated by `id`, and the first occurrence wins.

**Caching**
20. **Revisiting a filter?** Back to page 1, shown instantly from the cached page 1, then refreshed. Later pages
    come from the cache when reached.
21. **"Always refresh" granularity?** One network request per cached page read.
22. **Cache key?** The request URL with sorted query parameters. It includes the rocket, `limit` and `offset`,
    and the URL we build matches the API's `next` URL.
23. **Does a leaving subscriber cancel a shared request?** No. It unsubscribes, and the request still completes
    and fills the cache.
24. **Expiry or eviction?** None, the cache lives for the session (as SPEC §5 says). Optionally (A4), launch pages
    also persist in `localStorage` behind `VITE_PERSIST_LAUNCH_CACHE=true`; saved data is validated on load and the
    storage key is versioned (`…:v1`), so an incompatible old format is ignored rather than trusted.
25. **Refresh fails while cached rows show?** A non-blocking `role="status"` notice: "Couldn't refresh launches.
    Showing the last loaded results."

**UI**
26. **Dates?** The user's locale and timezone, with the timezone shown (e.g. "10 Dec 2025, 00:46 GMT+5:30").
    Detail follows `net_precision`: Second, Minute or Hour → date and time; Day or Week → date; Month → "December
    2025"; Quarter, Half, Year or Decade → year; missing or unknown → date and time. Wrapped in `<time datetime>`.
27. **Long details?** Clamped to 3 lines with CSS. When the text is actually cut off (measured, not guessed),
    a **Show more** button reveals it all and **Show less** clamps it again (SPEC amendment A2). The button says
    which launch it belongs to for screen readers ("Show more details for Flight 12").
28. **Fallbacks?** "Unknown mission", "—" (rocket), "Date TBD", "No details available.", and an inline SVG
    placeholder for missing or broken images.
29. **Breakpoints?** Below 768px: cards (phones in portrait and landscape). 768–1023px: table, which fits from
    768px (min-width 720px) and scrolls inside its own region only if text is enlarged. 1024px and up: table
    (SPEC amendment A3; 640px originally, changed because phones in landscape got a sideways-scrolling table).
30. **Responsive implementation?** `useMediaQuery` (`matchMedia`) renders `<table>` or `<ul>`. Unit tests use a fake
    `matchMedia`; Playwright checks real viewports at 375, 700 and 1280px.
31. **Empty copy?** "No SpaceX launches found." for All Rockets, "No launches found for <rocket>." otherwise.

**Process / tooling**
32. **React 18 or 19?** 19, as installed. CLAUDE.md updated.
33. **Playwright in scope?** Yes: one spec file (`e2e/launches.spec.ts`, 6 tests), fixtures only, no live API.
34. **Strict TypeScript?** Enabled in Phase 1.
35. **`chore:` commits?** Allowed for setup and tooling.


---

## 2. File tree (as planned; built as listed, plus `components/LaunchDate.tsx`, `components/ExpandableText.tsx`, `components/fallbacks.ts`,
`utils/errorMessage.ts`, `test/fixtureApi.ts`, `test/matchMedia.ts`, `test/intersectionObserver.ts`, `tsconfig.e2e.json`)
```
.env.development              VITE_API_BASE_URL=https://lldev.thespacedevs.com/2.3.0
.env.production               VITE_API_BASE_URL=https://ll.thespacedevs.com/2.3.0
vite.config.ts                + Vitest config (jsdom, setup file)
playwright.config.ts          Single-project Playwright config, starts `vite preview`
fixtures/                     DONE — see "Fixtures — FIXED" table above
src/
  main.tsx                    Mounts <App/> inside <StrictMode>
  App.tsx                     Owns selected rocket state; renders RocketFilter + LaunchList
  App.css                     Layout + breakpoints
  config.ts                   API_BASE_URL, PAGE_SIZE=3 (API limit = one page), MANUAL_PAGE_LIMIT=10, MANUFACTURER="SpaceX"
  api/types/types.ts  Raw API interfaces (Paginated<T>, ApiLaunch, ApiLauncherConfig), nullable where the API is
  api/errors/errors.ts  ApiError with kind: network | rate-limit | server | http | invalid-response
  api/http/http.ts  fetchJson(url, signal?): fetch + status → ApiError mapping + JSON parse
  api/guards/guards.ts  Hand-written type guards for paginated launch / config payloads
  api/launches/launches.ts  buildFirstPageUrl(rocket|null), fetchLaunchPage(url, signal?) → LaunchPage {launches, next}
  api/rockets/rockets.ts  fetchSpaceXRocketNames(): follows `next`, dedupes + sorts names
  domain/launch.ts            UI Launch type {id, missionName, rocketName, net, netPrecision, details, thumbnailUrl} + toLaunch()
  cache/queryCache/queryCache.ts  Framework-agnostic cache: entries Map + in-flight Map; peek/fetch/clear; optional persistence (A4)
  cache/cacheAndNetwork/cacheAndNetwork.ts  cacheAndNetwork(cache, key, fetcher, {onData, onError}) → unsubscribe fn (used by usePaginatedLaunches and useCacheAndNetwork)
  cache/sharedCache/sharedCache.ts  The app-wide singleton instance (+ reset for tests)
  hooks/<name>/<name>.ts + <name>.test.tsx   one folder per hook (as built):
    useCacheAndNetwork        Fixed-key hook (rocket list): {data, error, isLoading, isRefreshing}; remount to change key
    usePaginatedLaunches      One filter: useState for pages, loading, failed, refreshFailed; loadPage → cacheAndNetwork(); refs block double requests and ignore late responses after unmount; loadMore, retry, dedupe by id
    useInfiniteScroll         IntersectionObserver on a sentinel ref, enabled flag, disconnect on cleanup
    useMediaQuery             matchMedia subscription (Q30)
    useRocketFromUrl          Selected rocket ⇄ `?rocket=` (replaceState); unknown rocket → All Rockets (A5)
  utils/formatLaunchDate/formatLaunchDate.ts  Intl-based formatter honoring net_precision
  components/<Name>/<Name>.tsx + <Name>.test.tsx   one folder per component (as built):
    RocketFilter              Labelled native <select> with All Rockets + fetched names
    LaunchList                Chooses table vs cards; renders states, LoadMore; live region
    LaunchTable               Semantic <table> with <caption>, <th scope="col">
    LaunchCards               <ul> of <article> cards for mobile
    LaunchDate                <time> with precision-aware text
    PatchImage                <img loading="lazy"> with onError → placeholder, sized to avoid layout shift
    ExpandableText            Details clamped to 3 lines + Show more / Show less (A2)
    StatusMessage             Loading (role=status) / error (role=alert) / empty, optional Retry
    LoadMore                  'button' mode (pages 1–10) or 'scroll' mode: sentinel + useInfiniteScroll
  components/fallbacks.ts     Missing-value text shared by table and cards
  components/rowRendering.test.tsx  Re-render count test across LaunchTable and LaunchCards
test/
  setup.ts                    jest-dom matchers, cache reset, IO + matchMedia mocks
  fixtures.ts                 Typed fixture loaders
  mockFetch.ts                vi.fn fetch router: URL → fixture | status | rejection | deferred promise
  (unit tests colocated as *.test.ts(x) next to source)
e2e/launches.spec.ts          Load, filter, load more, mobile viewport — all via page.route fixtures
```

## 3. Phases (each ends green: `npm run lint`, `tsc -b`, `npm run test`; one commit; I stop and show the diff)

**Phase 1 — Setup & linting** ✅ done (b16beb5) (`chore:`)
Strict tsconfig, Vitest + RTL + jsdom, scripts `test` / `test:e2e`, env files, remove template cruft, StrictMode.
Tests: `App renders a heading` smoke test; lint + typecheck pass.

**Phase 2 — API service & types** ✅ done (b69bdbf, 1b404c3) (`feat:`) — first re-capture fixtures at `limit=30` (fixtures commit)
Tests (`api/*.test.ts`): success → mapped `LaunchBatch`; network failure → `ApiError(network)`; non-JSON / wrong shape →
`invalid-response`; 429 → `rate-limit`; 500/503 → `server`; empty results → `[]`, `next: null`; missing mission / rocket /
image / description → nulls not throws; `buildFirstBatchUrl` includes `limit=30`, manufacturer, encoded rocket name, omits
rocket for All; `next` URL used verbatim. (Since A1 was withdrawn: `LaunchPage`, `buildFirstPageUrl`, `limit=3`.)

**Phase 3 — Rocket configurations** ✅ done (2030601) (`feat:`)
`fetchSpaceXRocketNames` + `RocketFilter` (data passed as props, no cache yet).
Tests: follows `next` across config pages; dedupes "Falcon 9"; sorted; options = All Rockets + names; selecting calls
`onChange(name)`; selecting All calls `onChange(null)`; Tab reaches it; has accessible label. (Arrow-key selection in a
native `<select>` is browser behaviour jsdom does not implement. Phase 8 covers keyboard selection in Playwright
with type-ahead instead, because arrow keys behave differently per OS: on macOS they open the option popup.)

**Phase 4 — Cache & fetching hook** ✅ done (ecba60d, 5d167e2) (`test:` commit with failing tests, then `feat:`) — tests written first
Tests (`cache/*.test.ts`, no React): cache miss → fetch, no cached emit; cache hit → `onData(cached)` synchronously
before fetch resolves; fresh data → cache updated + `onData(fresh)`; failed refresh → cached kept, `onError` called,
entry unchanged; different rocket keys → separate entries; different `next` URLs → separate entries; concurrent identical
keys → fetcher called once; unsubscribe → no callbacks after; key normalization (param order).
Hook tests: `useCacheAndNetwork` shows cached then fresh; Strict Mode double-mount → one network call.
Wire `RocketFilter` to the hook.

**Phase 5 — Pagination & incremental loading** ✅ done (0aa7264) (`feat:`) — built with A1 batches; after A1
was withdrawn, each Load More is one request and the tests assert that instead.
`usePaginatedLaunches` + `LaunchList` (minimal markup) + Load More through page 10.
Tests: batch 1 auto-fetched and exactly 3 rows shown; click appends rows 4–6 with **zero** new fetch calls; 9 clicks →
30 rows, still one fetch; rows preserved on append; Load More hidden when all records are shown and `next` is null
(Falcon Heavy: 7 records in one batch → pages of 3/3/1, then hidden); button disabled/busy while a batch loads and double-click
→ one request; duplicate IDs across batches rendered once;
filter change resets to page 1 and refetches; switch back to All; filter A → B while A in flight → A's response ignored;
cached page 1 for a previous filter shown immediately then refreshed.

**Phase 6 — Launch table & responsive UI** ✅ done (3c03c99) (`feat:`)
Table, cards, PatchImage, StatusMessage, date formatting, CSS breakpoints.
Tests: five column headers; `formatLaunchDate` per precision + null; "—" fallbacks; image `onError` → placeholder, null
URL → placeholder; loading / error (429 copy, 5xx copy, Retry works) / empty / no-match states; mobile (matchMedia mocked)
renders list not table; Load More and select operable by keyboard; refresh-failed notice keeps rows.

**Phase 7 — Infinite scrolling** ✅ done (86d68a9) (`feat:`) — after A1 was withdrawn, every scroll to the end
requests one page; the batch wording below is historical.
`useInfiniteScroll`; LaunchList switches from button to sentinel after page 10.
Tests: after page 10 the button is gone and sentinel exists; IO intersect → page 11 triggers **exactly one** fetch of
batch 2 (its `next` URL); intersects for pages 12–20 → no new fetch; repeated intersects while batch 2 loads →
one request; stops when everything is shown and `next` is null (observer disconnected); observer disconnected on unmount and on filter change;
filter change returns to Load More mode.

**Phase 8 — Integration & E2E** ✅ done (9ac3493) (`test:`)
App-level integration tests through `mockFetch`, filling any SPEC §8 gaps; one Playwright spec (desktop + mobile viewport) with routed fixtures.
Tests: SPEC §8 checklist all mapped to a named test (I'll include the mapping table in the PR/README).

**Phase 9 — Performance, accessibility, review** ✅ done (1560458) (`fix:`/`refactor:`)
`React.memo` rows keyed by `id`, stable callbacks, image dimensions, focus management after Load More (later removed for simplicity), aria-live
announcements, README with architecture + trade-offs + decisions log. Run code review.
Tests: re-render count test for rows on append; full suite + E2E + build.

## 4. Dependencies to add (all dev; each needs your OK per CLAUDE.md)
| Package | Purpose | Replaces |
|---|---|---|
| `vitest` | Test runner (SPEC-mandated) | nothing (no runner today) |
| `jsdom` | DOM environment for Vitest | — |
| `@testing-library/react` | Render/query components & hooks (SPEC-mandated) | — |
| `@testing-library/user-event` | Realistic click/keyboard/select events for a11y tests | `fireEvent` |
| `@testing-library/jest-dom` | `toBeInTheDocument`, `toHaveAccessibleName`, etc. | hand-written assertions |
| `@playwright/test` | The single E2E test (CLAUDE.md) | — |

Deliberately **not** adding: msw (a small `vi.fn` fetch router is enough), zod (hand guards), date-fns (Intl),
clsx, any state/data library. Runtime dependencies stay `react` + `react-dom` only.

## 5. Where I think the spec makes the wrong call
1. **3 records per API request vs. 15 req/hour on production.** A1 (batches of 30) addressed this but was withdrawn
   in favour of the simpler original design; heavy browsing on production can still reach HTTP 429 (handled).
2. **Infinite scroll on a tall screen** chain-loads pages of 3 while the sentinel stays in view: one request each.
3. **Load More for pages 1–10, then infinite scroll** is two interaction models in one list. Infinite scroll also makes
   the page footer unreachable and is weaker for keyboard/screen-reader users. One model (Load More throughout, or
   infinite throughout with a fallback button) is cleaner.
4. **`cache-and-network` on offset pagination is inherently inconsistent.** If a launch is added/moved between page 1
   and the refresh of page 2, offsets shift: you get duplicates (masked by ID dedupe) or silently **skipped** records
   (not detectable). Cursor pagination or refreshing only page 1 would avoid it.
5. **"Always make a network request" with no staleness window** refetches data that's seconds old (e.g. flipping
   between two filters). A short freshness window (e.g. 30 s) keeps the Apollo-like UX at a fraction of the calls.
6. **Filtering by configuration `name` instead of `id`** works here only because duplicate names (all Falcon 9
   variants) happen to be what a user wants grouped; it's fragile to renames and needs URL encoding of "/" names.
   Filtering by id would be more robust but couldn't group variants — I'd keep name but call this out.
7. **"Responsive layouts" as a Vitest/RTL test** can't test CSS — jsdom has no layout. It only works if the layout
   switch is in JS (matchMedia), which is otherwise a worse choice (layout flash, extra re-render). Real responsive
   verification belongs in Playwright with viewports.
8. **Two separate "Empty results" and "No matching records"** are the same state in practice; and "Missing rocket
   information" can't really occur when you filter by rocket name. Fine to test, but they're not distinct features.
9. (Not the spec) The original fixtures were wrong (30-row non-SpaceX page 1, truncated page 2) — **now fixed**, see top.

## Verification (per phase and final)
`npm run lint && npx tsc -b && npm run test` each phase; Phase 8+ also `npm run test:e2e` and `npm run build`;
manual check in `npm run dev` against lldev at 375px / 768px / 1280px widths: dropdown, Load More to page 10,
auto-load from 11, end of list, filter switch mid-request, offline (DevTools) refresh keeps rows.

## Decisions I made
- One page = one API response of 3 launches (A1 withdrawn), so pagination needs no client-side slicing.
- Pages are requested only when needed (no prefetching), so no request is spent on a page nobody sees.
- "Show more" appears only when details are actually cut off, measured from the real layout (A2).
- Cards below 768px (A3), so no phone ever gets a sideways-scrolling table.
- The rocket filter lives in the URL (A5) via `history.replaceState`, with no router library: filter changes
  add no history entries, and a shared link selects the rocket before the first launches request.
- Persistence is opt-in (A4) and lives in `QueryCache`, so the hooks and components are unchanged; only launch
  pages are saved (the rocket list is small and changes rarely).
