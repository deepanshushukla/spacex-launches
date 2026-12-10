import { useEffect, useState } from 'react'

// The selected rocket lives in the URL as ?rocket=<name> (SPEC amendment A5), so a
// link can be shared and opens with the same filter. null = All Rockets (no param).
const PARAM = 'rocket'

function readRocketFromUrl(): string | null {
  const rocket = new URLSearchParams(window.location.search).get(PARAM)
  return rocket === null || rocket.trim() === '' ? null : rocket
}

// replaceState, not pushState: changing the filter doesn't add history entries,
// so Back leaves the page as usual. Other parameters and the path are kept.
function writeRocketToUrl(rocket: string | null): void {
  const url = new URL(window.location.href)
  if (rocket === null) url.searchParams.delete(PARAM)
  else url.searchParams.set(PARAM, rocket)
  if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url)
}

// Returns [rocket, setRocket], like useState, kept in sync with the URL.
// `knownRockets` is the rocket list once loaded (undefined while loading or failed):
// a link naming a rocket that doesn't exist (typo, renamed) falls back to All Rockets.
export function useRocketFromUrl(
  knownRockets: string[] | undefined,
): [string | null, (rocket: string | null) => void] {
  // Read once, on the first render, so a shared link's filter is used for the
  // very first launches request.
  const [requested, setRequested] = useState(readRocketFromUrl)

  const isUnknown = requested !== null && knownRockets !== undefined && !knownRockets.includes(requested)
  const rocket = isUnknown ? null : requested

  // Keep the address bar in step with the filter, including removing an unknown rocket.
  useEffect(() => {
    writeRocketToUrl(rocket)
  }, [rocket])

  return [rocket, setRequested]
}
