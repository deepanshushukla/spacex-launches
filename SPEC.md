# SpaceX Launch Explorer — Take-Home Assignment

## Objective

Build a responsive React application that fetches SpaceX launch information from The Space Devs Launch Library 2 API v2.3.0 and displays it in a table.

The application must support:
- Rocket filtering.
- Incremental loading.
- Infinite scrolling.
- In-memory caching that mimics Apollo's `cache-and-network` fetch policy.

## Amendments (2026-12-10)

Changes agreed after the original spec. Affected lines are marked with the amendment number.

- **A1 — withdrawn.** For a while the app fetched 30 launches per request and showed
  them 3 at a time, to stay under the production API's 15-requests-per-hour anonymous
  limit. It was withdrawn the same day in favour of the original design below (3
  launches per request), which is simpler and did not hit the limit in practice.
- **A2 — Expandable details.** The Details text is clamped to 3 lines. When it is cut
  off, a **Show more** control reveals the full text and **Show less** clamps it again.
  The control is keyboard-accessible and tells screen readers which launch it belongs to.
- **A3 — Breakpoints.** Mobile (card layout) is below 768px wide, so phones use cards
  in portrait and landscape. Tablet is 768–1023px and desktop 1024px and up, both
  using the table.
- **A4 — Optional persistent launch cache.** With `VITE_PERSIST_LAUNCH_CACHE=true`, loaded
  launch pages are also saved to `localStorage` and restored when the app loads, so a
  reload shows them at once (cache-and-network still refreshes them). Off by default,
  which keeps the session-only cache below. Saved data is validated on load; storage
  errors (full, blocked) fall back to the in-memory cache. The rocket list is not saved.
- **A5 — Rocket filter in the URL.** The selected rocket is kept in the address as
  `?rocket=<name>` (removed for All Rockets), so a filtered view can be shared or
  reloaded. Opening such a link selects that rocket and loads its launches. A link naming
  an unknown rocket falls back to All Rockets once the rocket list has loaded. Changing
  the filter does not add browser-history entries.

## 1. API Integration

Base URL:
https://ll.thespacedevs.com/2.3.0

### Launch API

Endpoint:
GET /launches/

Use the following initial query parameters:
- `limit=3`
- `rocket__configuration__manufacturer__name=SpaceX`

Use the API's `next` URL to retrieve subsequent pages.

Do not manually calculate offsets when the API provides a `next` URL.

### Rocket Configuration API

Endpoint:
GET /launcher_configurations/

Use it to dynamically populate the rocket filter dropdown.

Filter configurations to SpaceX rockets.

Do not hardcode rocket names.

### Rocket Filtering

Use the rocket configuration name as the filter parameter:

`rocket__configuration__name=<selected rocket name>`

Provide an `All Rockets` option.
**[A5]** Keep the selected rocket in the URL (`?rocket=<name>`) and restore it from a shared link.

When the selected rocket changes:
- Reset the currently displayed launch records.
- Reset pagination.
- Fetch the first page for the selected rocket.
- Reuse cached data if available.

## 2. Launch Table

Display the following columns:

| Column | API property |
|---|---|
| Mission Name | `mission.name` |
| Rocket Name | `rocket.configuration.name` |
| Launch Date | `net` |
| Details | `mission.description` |
| Patch | `image.thumbnail_url` |

Requirements:
- Display launch records in a semantic HTML table on desktop.
- Format dates consistently.
- Display a fallback when optional data is missing.
- Display the patch image using `image.thumbnail_url`.
- Handle missing or invalid images gracefully.
- **[A2]** Clamp Details to 3 lines; when cut off, offer Show more / Show less.
- Use the launch `id` as the unique record identifier.

## 3. Pagination and Incremental Loading

Fetch exactly 3 records per API page.

Expected behaviour:

1. Initially fetch page 1 automatically.
2. Display a Load More button below the table.
3. Each click loads the next page and appends its records.
4. Continue manual loading through page 10.
5. Starting with page 11, use infinite scrolling to load additional records automatically.
6. Continue infinite scrolling until the API's `next` property is null.
7. Prevent duplicate requests.
8. Prevent duplicate launch records using launch IDs.

Show appropriate loading indicators during additional requests.

Disable or hide Load More when there are no more records.

## 4. Rocket Filtering

The dropdown must:
- Display all available SpaceX rocket configurations.
- Include an All Rockets option.
- Fetch matching launch records when the selection changes.
- Reset the current pagination sequence.
- Prevent responses from an older filter selection from overwriting newer results.

## 5. Caching

Implement an in-memory cache that mimics Apollo's `cache-and-network` fetch policy.

Expected behaviour:

1. Check the cache before making a network request.
2. If cached data exists, display it immediately.
3. Always make a network request to refresh the data.
4. Update the cache after a successful response.
5. Update the UI when fresh data arrives.
6. Keep cached results available if a refresh fails.
7. Use separate cache entries for different filters and pages.
8. Support concurrent identical requests without unnecessary duplicate network calls.
9. Preserve previously loaded pages when appending new pages.

Cache keys must include all relevant query parameters, including the selected rocket and pagination URL.

The cache should be shared across component instances for the lifetime of the application session.
**[A4]** Optionally, launch pages can also persist across sessions in `localStorage` (off by default).

## 6. Error and Loading States

Handle:
- Initial loading.
- Loading additional pages.
- Network failures.
- HTTP 429 rate limiting.
- HTTP 5xx responses.
- Empty results.
- Missing mission information.
- Missing rocket information.
- Missing launch images.
- No matching records.
- Failed background cache refresh.

Do not remove usable cached data because a background refresh failed.

## 7. Responsive Design

Desktop:
- Display all five table columns.

Tablet:
- Maintain readable column widths and handle overflow.

Mobile:
- Use a card/list layout instead of forcing a wide table.
- **[A3]** Mobile is below 768px wide (portrait and landscape phones); tablet is 768–1023px.

Ensure the dropdown, images, loading indicators and pagination controls work at all supported screen sizes.

## 8. Testing Requirements

Use Vitest and React Testing Library.

Cover the following areas:

### API
- Successful response.
- Network failure.
- Invalid response.
- HTTP 429.
- Empty results.
- Missing nested properties.

### Cache
- Cache hit.
- Cache miss.
- Cached data displayed before network response.
- Fresh network data updates the cache.
- Failed refresh retains cached data.
- Different filters create different cache entries.
- Different pagination pages create different cache entries.
- Concurrent identical requests are deduplicated.

### Pagination
- Initial page loading.
- Loading additional pages.
- Transition from page 10 to page 11.
- Infinite scrolling.
- End of available results.
- Duplicate request prevention.
- Duplicate record prevention.

### Filtering
- Dropdown options.
- Selecting a rocket.
- Switching back to All Rockets.
- Pagination reset.
- Switching filters during an active request.
- Cached results for previously selected filters.

### UI
- Loading state.
- Error state.
- Empty state.
- Missing image fallback.
- Responsive layouts.
- Keyboard accessibility.

## 9. Technical Constraints

- Use React and TypeScript.
- Use native React hooks.
- Keep API services separate from UI components.
- Implement a custom data-fetching hook.
- Implement caching without Apollo Client.
- Do not introduce Redux, Zustand or React Query.
- Keep components small and maintainable.
- Avoid unnecessary re-renders.
- Handle stale requests and component unmounting.
- Support React Strict Mode.
- Clean up IntersectionObserver instances.
- Keep the implementation testable.

## 10. Development Workflow

Before implementing:
1. Inspect the API response and verify actual field names.
2. Inspect pagination behaviour and response metadata.
3. Define TypeScript interfaces.
4. Propose the architecture and explain important trade-offs.
5. Identify edge cases and write an implementation plan.

Implement in small milestones:
1. Project setup and linting.
2. API service and types.
3. Rocket configuration fetching.
4. Custom caching and fetching hook.
5. Pagination and incremental loading.
6. Launch table and responsive UI.
7. Infinite scrolling.
8. Unit and integration tests.
9. Performance, accessibility and code review.

Do not generate the entire application in one step. Complete and test each milestone before moving to the next.
