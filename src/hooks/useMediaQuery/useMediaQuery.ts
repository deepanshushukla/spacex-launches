import { useCallback, useSyncExternalStore } from 'react'

// True while the CSS media query matches; re-renders when that changes.
// useSyncExternalStore is React's built-in way to read a browser value that
// can change outside React, without tearing between renders.
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mediaQueryList = window.matchMedia(query)
      mediaQueryList.addEventListener('change', onChange)
      return () => mediaQueryList.removeEventListener('change', onChange)
    },
    [query],
  )

  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false, // no window during server rendering: assume the desktop layout
  )
}
