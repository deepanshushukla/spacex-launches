import { useEffect, useRef, type RefObject } from 'react'

// Keeps keyboard focus sensible when a button press adds launches to the list.
//
// When Load More or Retry is pressed and the new launches appear, that button may
// have been removed (Load More at page 10 or at the last page; Retry always).
// Focus would then drop to <body>, sending keyboard and screen-reader users back
// to the top of the page. In that case only, focus moves to the first new launch.
//
// Usage: attach `listRef` to the element containing the launches, and call
// `expectNewLaunches()` just before a button starts loading more.
export function useFocusNewLaunch(launchCount: number): {
  listRef: RefObject<HTMLElement | null>
  expectNewLaunches: () => void
} {
  const listRef = useRef<HTMLElement | null>(null)
  // Index of the first launch the pending press will add; null when none is pending.
  const firstNewIndex = useRef<number | null>(null)

  useEffect(() => {
    const index = firstNewIndex.current
    if (index === null || launchCount <= index) return // new launches not on screen yet
    firstNewIndex.current = null
    const focusWasLost = document.activeElement === null || document.activeElement === document.body
    if (!focusWasLost) return // e.g. Load More is still there and still focused
    listRef.current?.querySelectorAll<HTMLElement>('[data-launch-heading]')[index]?.focus()
  }, [launchCount])

  return {
    listRef,
    expectNewLaunches: () => {
      firstNewIndex.current = launchCount
    },
  }
}
