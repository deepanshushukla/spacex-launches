# SpaceX Launch Explorer — Questions, Plan, Dependencies, Pushback

## Context
Take-home: React + TS app listing SpaceX launches from Launch Library 2 (v2.3.0) with rocket filter,
Load More → infinite scroll at page 11, and a hand-written `cache-and-network` cache (the graded core).
Repo today: Vite scaffold (template `App.tsx`, no test tooling) + two fixtures. No code written in this step.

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
| `launches-spacex-p1.json` | `/launches/?limit=3&rocket__configuration__manufacturer__name=SpaceX` | 194 / 3 / yes |
| `launches-spacex-p2.json` | p1's `next` | 194 / 3 / yes |
| `launches-falcon-heavy-p1.json` | p1 query + `rocket__configuration__name=Falcon Heavy` | 7 / 3 / yes |
| `launches-falcon-heavy-p2.json` | its `next` | 7 / 3 / yes |
| `launches-falcon-heavy-p3-last.json` | its `next` — **end of results** | 7 / 1 / null |
| `launches-starship-p1.json` | `rocket__configuration__name=Starship` | 7 / 3 / yes |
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
- ⚠️ **After SPEC amendment A1 these must be re-captured with `limit=30`** (prerequisite for Phase 2).
  Expected: spacex p1 + p2 (30 rows each, `next` set), falcon-heavy p1 (7 rows, `next: null`, so the end of results
  arrives in a single batch), starship p1 (7 rows), empty, configurations (unchanged), and missing-fields rebuilt from the new p1.

### SPEC amendment A1 — fetch batches of 30, display pages of 3
Verified via `GET /2.3.0/api-throttle/`: prod = **15 requests / 3600 s** per IP (5 were already used from this IP
when I checked). lldev reports the same limit but didn't count my fetches toward it.
| Browsing All Rockets to… | `limit=3` (original) | batch 30 / page 3 (A1) |
|---|---|---|
| page 10 | 10 + 1 rocket-list call | 1 + 1 |
| page 20 | 20 + 1 | 2 + 1 |
| revisit a filter | 1 per cached page refreshed | 1 per cached batch |

The design split this creates:
- **API layer + cache** deal only in *batches*: the cache key is the batch URL, and each cache entry is one API response.
- **`usePaginatedLaunches`** keeps all loaded batches (deduped by `id`) and a `visibleCount`. "Load more" does
  `visibleCount += 3`. If `visibleCount` then exceeds the records in memory and `next` is not null, it fetches
  the next batch. `pageCount = ceil(visibleCount / 3)` drives the page-10 → 11 switch.
- Tradeoff: the first load is ~10× bigger (≈ 350 KB of normal-mode JSON instead of ≈ 38 KB), so the first rows appear
  a little later. Acceptable for this app.

---

## 1. Questions (ambiguities / contradictions / missing decisions)
My proposed default is in brackets — say "defaults OK" or override per number.
Numbers are kept stable for reference; gaps (1, 32–35) were resolved in CLAUDE.md
(API host per env, React 19, Playwright in scope, `chore:` commits). Adding `"strict": true` to tsconfig is
simply a Phase 1 task, since CLAUDE.md already requires it.

**API & environment**
2. ~~Re-capture fixtures?~~ Done. Remaining choice: keep the full real responses (11–50 KB each), or trim each
   record to the fields we use? [Keep full — they're real API output, and the guards should tolerate extra fields.]
3. Ordering: `/launches/` with no `ordering` returns oldest→newest across past+upcoming. Keep API default, or
   `ordering=-net` (newest first), or use `/launches/upcoming|previous`? SPEC only lists two params. [API default, no extra param.]
4. `response_mode`: `mode=list` drops `mission`, so normal mode (~10 KB/launch) is required. OK? [Yes.]
5. HTTP 429: show a message + manual Retry, or auto-retry honoring `Retry-After`? [Message + Retry button, no auto-retry.]
6. 5xx / network: same — message + Retry, keeping already-shown rows? [Yes.]
7. "Invalid response": hand-written runtime type guards, or add `zod`? [Hand-written guards; no dependency.]

**Rocket dropdown**
8. Multiple configurations share a `name` ("Falcon 9" for v1.0/v1.1/FT/Block 5). Dedupe by `name` (one "Falcon 9"
   option that matches all variants)? [Yes — the filter param is by name, so duplicates would be identical options.]
9. Include inactive/retired rockets (Falcon 1, Falcon 9 v1.0)? [Include all — "display all available".]
10. `launcher_configurations` is paginated. Follow `next` until null, or one call with a large `limit`? [Follow `next` with `limit=100` — 1 call in practice.]
11. Filter param: send `rocket__configuration__name=X` **in addition to** the manufacturer param? [Yes, keep both.]
12. Should the rocket list also go through the cache-and-network cache? [Yes, same cache.]
13. If configs fail to load: dropdown shows only "All Rockets" + inline error, table still works? [Yes.]
14. Option order? [Alphabetical, "All Rockets" first.]

**Pagination**
15. "Manual loading through page 10": batch 1 auto-fetched and page 1 shown; 9 clicks reveal pages 2–10 from memory;
    then the Load More button disappears and a scroll sentinel reveals 11+ (fetching batch 2 on the way). Correct? [Yes.]
16. Is the page counter per filter (reset to 1 on filter change)? [Yes.]
17. Once infinite scroll is active, keep a visible fallback "Load more" button for when the sentinel is already
    in view / IO unsupported? [No extra button; sentinel re-observes after each page so a tall viewport chains loads.]
18. If batch N fails, retry the same `next` URL; rows already shown stay. [Yes.]
19. A background refresh of batch N may return different rows/`next` (data shifted). Replace batch N's rows in place
    and take the new `next`; `visibleCount` stays the same? [Yes; dedupe by id across batches, first occurrence wins.]

**Caching**
20. Switching back to a previously-viewed filter: SPEC says both "reset pagination" and "reuse cached data". Show
    cached batch 1 with `visibleCount = 3` (pagination reset, rows instant), or restore the old scroll depth?
    [Reset to page 1 from cached batch 1; later batches still come from cache when reached.]
21. "Always refresh" applies to each cached *batch* when it's read (one network call per batch, not per page). [Yes.]
22. Cache key: the full normalized request URL (batch 1 = built URL, later batches = API's `next`), which already
    contains rocket, limit and offset. OK? [Yes; params sorted so key order is stable.]
23. In-flight dedupe: identical concurrent requests share one promise; does an unmounted/stale consumer abort the
    shared fetch? [No — consumers unsubscribe; the shared fetch completes and still populates the cache.]
24. Any TTL / size limit / eviction? [None — session lifetime, as specified.]
25. When a refresh fails but cached data is shown: silent, or a non-blocking "couldn't refresh" notice? [Small `role=status` notice.]

**UI**
26. Date format and timezone; honor `net_precision` (e.g. show "Mar 2026" for Month precision)? [User's locale via
    `Intl.DateTimeFormat`, explicit timezone label (e.g. "9 Dec 2025, 09:11 IST"); precision ≥ Day → date only, Month → "Mar 2026".]
27. Long `mission.description` (up to ~1000 chars): full text, CSS line-clamp, or expand toggle? [Line-clamp 3 lines, full text in DOM.]
28. Fallback copy: "—" for missing values, generic rocket placeholder SVG for missing/broken images? [Yes, inline SVG, no asset.]
29. Breakpoints: mobile < 640px cards, tablet 640–1023 table with horizontal scroll container, desktop ≥ 1024. [Yes.]
30. Responsive implementation: CSS-only (render one semantic list, restyle) or JS `matchMedia` choosing table vs cards?
    jsdom can't evaluate CSS media queries, so the "Responsive layouts" unit test only means something with matchMedia.
    [`useMediaQuery` hook rendering `<table>` or `<ul>`; unit test mocks `matchMedia`; Playwright checks real viewports.]
31. "Empty results" vs "No matching records": different copy for All Rockets vs a specific rocket? [Yes.]


---

## 2. File tree (target)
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
  config.ts                   API_BASE_URL, API_BATCH_SIZE=30, PAGE_SIZE=3, MANUAL_PAGE_LIMIT=10, MANUFACTURER="SpaceX"
  api/types.ts                Raw API interfaces (Paginated<T>, ApiLaunch, ApiLauncherConfig), nullable where the API is
  api/errors.ts               ApiError with kind: network | rate-limit | server | http | invalid-response
  api/http.ts                 fetchJson(url, signal?): fetch + status → ApiError mapping + JSON parse
  api/guards.ts               Hand-written type guards for paginated launch / config payloads
  api/launches.ts             buildFirstPageUrl(rocket|null), fetchLaunchPage(url) → LaunchPage {launches, next}
  api/rockets.ts              fetchSpaceXRocketNames(): follows `next`, dedupes + sorts names
  domain/launch.ts            UI Launch type {id, missionName, rocketName, net, netPrecision, details, thumbnailUrl} + toLaunch()
  cache/queryCache.ts         Framework-agnostic cache: entries Map + in-flight Map; peek/fetch/clear
  cache/cacheAndNetwork.ts    cacheAndNetwork(cache, key, fetcher, {onData, onError}) → unsubscribe fn
  cache/sharedCache.ts        The app-wide singleton instance (+ reset for tests)
  hooks/useCacheAndNetwork.ts Single-key hook (rocket list): {data, error, isLoading, isRefreshing}
  hooks/usePaginatedLaunches.ts  One filter: loaded batches + visibleCount; loadMore, pageCount, hasMore, dedupe by id, stale-filter guard
  hooks/useInfiniteScroll.ts  IntersectionObserver on a sentinel ref, enabled flag, disconnect on cleanup
  hooks/useMediaQuery.ts      matchMedia subscription (pending Q30)
  utils/formatLaunchDate.ts   Intl-based formatter honoring net_precision
  components/RocketFilter.tsx Labelled native <select> with All Rockets + fetched names
  components/LaunchList.tsx   Chooses table vs cards; renders states, Load More, sentinel
  components/LaunchTable.tsx  Semantic <table> with <caption>, <th scope="col">
  components/LaunchCards.tsx  <ul> of <article> cards for mobile
  components/PatchImage.tsx   <img loading="lazy"> with onError → placeholder, sized to avoid layout shift
  components/StatusMessage.tsx  Loading (role=status) / error (role=alert) / empty, optional Retry
  components/LoadMoreButton.tsx  Button with busy/disabled states
test/
  setup.ts                    jest-dom matchers, cache reset, IO + matchMedia mocks
  fixtures.ts                 Typed fixture loaders
  mockFetch.ts                vi.fn fetch router: URL → fixture | status | rejection | deferred promise
  (unit tests colocated as *.test.ts(x) next to source)
e2e/launches.spec.ts          Load, filter, load more, mobile viewport — all via page.route fixtures
```

## 3. Phases (each ends green: `npm run lint`, `tsc -b`, `npm run test`; one commit; I stop and show the diff)

**Phase 1 — Setup & linting** (`chore:`)
Strict tsconfig, Vitest + RTL + jsdom, scripts `test` / `test:e2e`, env files, remove template cruft, StrictMode.
Tests: `App renders a heading` smoke test; lint + typecheck pass.

**Phase 2 — API service & types** (`feat:`) — first re-capture fixtures at `limit=30` (fixtures commit)
Tests (`api/*.test.ts`): success → mapped `LaunchPage`; network failure → `ApiError(network)`; non-JSON / wrong shape →
`invalid-response`; 429 → `rate-limit`; 500/503 → `server`; empty results → `[]`, `next: null`; missing mission / rocket /
image / description → nulls not throws; `buildFirstPageUrl` includes `limit=30`, manufacturer, encoded rocket name, omits
rocket for All; `next` URL used verbatim.

**Phase 3 — Rocket configurations** (`feat:`)
`fetchSpaceXRocketNames` + `RocketFilter` (data passed as props, no cache yet).
Tests: follows `next` across config pages; dedupes "Falcon 9"; sorted; options = All Rockets + names; selecting calls
`onChange(name)`; selecting All calls `onChange(null)`; keyboard (Tab focus, arrow selection); has accessible label.

**Phase 4 — Cache & fetching hook** (`test:` commit with failing tests, then `feat:`) — tests written first
Tests (`cache/*.test.ts`, no React): cache miss → fetch, no cached emit; cache hit → `onData(cached)` synchronously
before fetch resolves; fresh data → cache updated + `onData(fresh)`; failed refresh → cached kept, `onError` called,
entry unchanged; different rocket keys → separate entries; different `next` URLs → separate entries; concurrent identical
keys → fetcher called once; unsubscribe → no callbacks after; key normalization (param order).
Hook tests: `useCacheAndNetwork` shows cached then fresh; Strict Mode double-mount → one network call.
Wire `RocketFilter` to the hook.

**Phase 5 — Pagination & incremental loading** (`feat:`)
`usePaginatedLaunches` + `LaunchList` (minimal markup) + Load More through page 10.
Tests: batch 1 auto-fetched and exactly 3 rows shown; click appends rows 4–6 with **zero** new fetch calls; 9 clicks →
30 rows, still one fetch; rows preserved on append; Load More hidden when all records are shown and `next` is null
(Falcon Heavy: 7 records → pages of 3/3/1, then hidden); button disabled/busy while a batch loads and double-click
→ one request; duplicate IDs across batches rendered once;
filter change resets to page 1 and refetches; switch back to All; filter A → B while A in flight → A's response ignored;
cached page 1 for a previous filter shown immediately then refreshed.

**Phase 6 — Launch table & responsive UI** (`feat:`)
Table, cards, PatchImage, StatusMessage, date formatting, CSS breakpoints.
Tests: five column headers; `formatLaunchDate` per precision + null; "—" fallbacks; image `onError` → placeholder, null
URL → placeholder; loading / error (429 copy, 5xx copy, Retry works) / empty / no-match states; mobile (matchMedia mocked)
renders list not table; Load More and select operable by keyboard; refresh-failed notice keeps rows.

**Phase 7 — Infinite scrolling** (`feat:`)
`useInfiniteScroll`; LaunchList switches from button to sentinel after page 10.
Tests: after page 10 the button is gone and sentinel exists; IO intersect → page 11 triggers **exactly one** fetch of
batch 2 (its `next` URL); intersects for pages 12–20 → no new fetch; repeated intersects while batch 2 loads →
one request; stops when everything is shown and `next` is null (observer disconnected); observer disconnected on unmount and on filter change;
filter change returns to Load More mode.

**Phase 8 — Integration & E2E** (`test:`)
App-level integration tests through `mockFetch`, filling any SPEC §8 gaps; one Playwright spec (desktop + mobile viewport) with routed fixtures.
Tests: SPEC §8 checklist all mapped to a named test (I'll include the mapping table in the PR/README).

**Phase 9 — Performance, accessibility, review** (`fix:`/`refactor:`)
`React.memo` rows keyed by `id`, stable callbacks, image dimensions, focus management after Load More, aria-live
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
1. ~~3 records per API request vs. 15 req/hour~~ — **fixed by SPEC amendment A1** (batches of 30, pages of 3).
2. **Infinite scroll on a tall screen** still chain-reveals pages of 3 while the sentinel stays in view, but these
   come from memory now, so it costs nothing on the network. It stays as the spec describes it.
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
- Batch size 30 (not 20 or 100): it lines up exactly with the 10 manual pages, so the second request happens at the
  page 10 → 11 boundary the spec already defines. That's easy to explain and easy to test.
- Fetch the next batch only when it's needed (when a reveal runs past the records in memory), not ahead of time.
  Fetching ahead would hide the spinner at page 11, but it spends rate-limited requests the user may never use.
