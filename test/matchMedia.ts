// jsdom has no window.matchMedia. This fake evaluates min-width / max-width
// queries against a viewport width the test controls (desktop by default).
const DEFAULT_WIDTH = 1280

let viewportWidth = DEFAULT_WIDTH
const listeners = new Set<EventListenerOrEventListenerObject>()

function evaluate(query: string): boolean {
  const max = /max-width:\s*(\d+)px/.exec(query)
  const min = /min-width:\s*(\d+)px/.exec(query)
  return (!max || viewportWidth <= Number(max[1])) && (!min || viewportWidth >= Number(min[1]))
}

function notify() {
  const event = new Event('change')
  listeners.forEach((listener) =>
    typeof listener === 'function' ? listener(event) : listener.handleEvent(event),
  )
}

function fakeMatchMedia(query: string): MediaQueryList {
  return {
    matches: evaluate(query),
    media: query,
    onchange: null,
    addEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
      listeners.add(listener)
    },
    removeEventListener: (_type: string, listener: EventListenerOrEventListenerObject) => {
      listeners.delete(listener)
    },
    // Deprecated API, not used by the app; present so the object satisfies the type.
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }
}

export function installMatchMedia(): void {
  window.matchMedia = fakeMatchMedia
}

// Wrap in act() when components are mounted, since listeners re-render them.
export function setViewportWidth(width: number): void {
  viewportWidth = width
  notify()
}

export function resetViewport(): void {
  viewportWidth = DEFAULT_WIDTH
  listeners.clear()
}
