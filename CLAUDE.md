# Project rules for Claude Code

## Context
This is a take-home assignment. I must be able to explain every line in the
interview, so prefer the clearest implementation over the cleverest one.

Read SPEC.md before any task. SPEC.md is the source of truth.

## Stack
React 19 + TypeScript (strict) + Vite. Vitest + React Testing Library.
Playwright for the single E2E test (in scope even though SPEC.md doesn't mention
it; it uses mocked routes with fixtures, never the live API).

## API host
- Base URL comes from `VITE_API_BASE_URL`.
- Development (`.env.development`) uses `https://lldev.thespacedevs.com/2.3.0`.
- Production (`.env.production`) uses `https://ll.thespacedevs.com/2.3.0` (SPEC.md).
  Prod allows ~15 anonymous req/hour, so never point dev or tests at it.
- `VITE_PERSIST_LAUNCH_CACHE=true` (any env file) also saves launch pages to
  localStorage (SPEC amendment A4). Leave it off in `.env.test`.
- Tests (`.env.test`) use `https://ll.test.invalid/2.3.0`. `.invalid` never resolves,
  so a test that forgets to mock fetch fails instead of calling a real API.

## Fixtures (`/fixtures`)
Captured from lldev with `limit=30&rocket__configuration__manufacturer__name=SpaceX`.
Don't edit captured files by hand. The app requests 3 launches per page, so tests
never serve these files whole: the fake API (`test/fixtureApi.ts`, and its twin in
`e2e/launches.spec.ts`) pages through them 3 at a time with real `next` URLs.
- `launches-spacex-p1.json`, `launches-spacex-p2.json`: All Rockets; together
  60 launches (20 pages of 3), no shared ids.
- `launches-falcon-heavy.json`: rocket filter, 7 launches (pages of 3, 3, 1).
- `launches-starship.json`: a second filter, 7 launches.
- `launches-empty.json`: real empty result (Falcon 1).
- `launcher-configurations-spacex.json`: 13 configs, 6 distinct names.
- `launches-missing-fields.json`: the only HAND-MADE fixture (null mission,
  rocket, image, description, net; broken thumbnail URL).
Error cases (invalid JSON, wrong shape, 429, 5xx) are inlined in tests.

## Hard rules
- Do NOT add a dependency without asking me first and saying what it replaces.
- No `any`. No non-null assertions (`!`) without a comment explaining why.
- Do NOT implement anything that is not in SPEC.md. If the spec is unclear or
  contradictory, stop and ask me instead of guessing.
- The cache layer is the graded core of this assignment: write its tests before
  its implementation, and keep it framework-agnostic (no React imports).
- Tests use fixtures in /fixtures. Never call the live API from a test.
- Keep files small and single-purpose. No premature abstraction: no generic
  repository or factory layers for one endpoint.

## Workflow
- Work one phase of the plan at a time. Stop at the end of each phase, run the
  tests, and show me the diff before moving on.
- One commit per phase, conventional commits (`feat:`, `test:`, `fix:`, and
  `chore:` for setup and tooling).
- If you make a decision the spec does not cover, list it at the end of your
  message under "Decisions I made" so I can review and record it.

## Commands
- `npm run dev` — dev server (points at lldev)
- `npm run test` — unit tests
- `npm run test:e2e` — Playwright
- `npm run build` — production build
