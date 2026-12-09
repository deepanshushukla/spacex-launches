# SpaceX Launch Explorer — Take-Home Assignment

## Objective

Build a responsive React application that fetches SpaceX launch information from The Space Devs Launch Library 2 API v2.3.0 and displays it in a table.

The application must support:
- Rocket filtering.
- Incremental loading.
- Infinite scrolling.
- In-memory caching that mimics Apollo's `cache-and-network` fetch policy.

## Amendment A1 — fetch in batches of 30, display in pages of 3 (2026-12-10)

**Reason.** The production API allows 15 anonymous requests per hour. We checked
`GET /2.3.0/api-throttle/`: `your_request_limit: 15`, `limit_frequency_secs: 3600`.
With `limit=3`, reaching page 11 takes 11 launch requests plus 1 rocket-list request,
which is close to the hourly limit. Each refresh of a cached page uses another
request. A reviewer would hit HTTP 429 within one session.

**Change.** We separate the size of an API request from the size of a UI page:
- **API batch** = one network request with `limit=30`.
- **UI page** = 3 records shown on screen.
- One batch holds exactly 10 UI pages. Pages 1–10 (the manual Load More range) come
  from the first request. Page 11, where infinite scrolling starts, is the first page
  that needs a second request.

Example: browsing All Rockets to page 20 takes 2 launch requests + 1 rocket-list
request, compared with 21 at `limit=3`.

The amended lines below are marked **[A1]**. The original text is struck through so
the change can be traced back.

## 1. API Integration

Base URL:
https://ll.thespacedevs.com/2.3.0

### Launch API

Endpoint:
GET /launches/

Use the following initial query parameters:
- ~~`limit=3`~~ **[A1]** `limit=30`
- `rocket__configuration__manufacturer__name=SpaceX`

Use the API's `next` URL to retrieve subsequent ~~pages~~ **[A1]** batches.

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
- Use the launch `id` as the unique record identifier.

## 3. Pagination and Incremental Loading

~~Fetch exactly 3 records per API page.~~
**[A1]** Fetch 30 records per API batch and display 3 records per UI page.
"Page" below means a UI page of 3 records. When the next UI page isn't fully in
memory and `next` is not null, fetch the next batch.

Expected behaviour:

1. Initially fetch ~~page 1~~ **[A1]** the first batch automatically and display page 1.
2. Display a Load More button below the table.
3. Each click ~~loads the next page and appends its records~~ **[A1]** appends the next
   3 records from memory. For pages 2–10 this makes no network request.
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
7. Use separate cache entries for different filters and ~~pages~~ **[A1]** API batches
   (the cache stores API responses; UI pages are slices of them).
8. Support concurrent identical requests without unnecessary duplicate network calls.
9. Preserve previously loaded pages when appending new pages.

Cache keys must include all relevant query parameters, including the selected rocket and pagination URL.

The cache should be shared across component instances for the lifetime of the application session.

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
- Different ~~pagination pages~~ **[A1]** API batches create different cache entries.
- Concurrent identical requests are deduplicated.

### Pagination
- Initial page loading.
- Loading additional pages.
- Transition from page 10 to page 11.
- **[A1]** Pages 2–10 are served from the first batch with no extra network request.
- **[A1]** Page 11 triggers exactly one request for the second batch.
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
