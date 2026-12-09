import { act } from '@testing-library/react'

// jsdom has no IntersectionObserver. This fake records every observer the app
// creates; tests decide when an observed element "scrolls into view".
class FakeIntersectionObserver implements IntersectionObserver {
  static instances: FakeIntersectionObserver[] = []

  readonly root = null
  readonly rootMargin: string
  readonly thresholds: readonly number[] = [0]
  readonly scrollMargin = '0px'
  readonly targets = new Set<Element>()
  disconnected = false
  private readonly callback: IntersectionObserverCallback

  constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
    this.callback = callback
    this.rootMargin = options?.rootMargin ?? '0px'
    FakeIntersectionObserver.instances.push(this)
  }

  observe(target: Element): void {
    this.targets.add(target)
  }

  unobserve(target: Element): void {
    this.targets.delete(target)
  }

  disconnect(): void {
    this.disconnected = true
    this.targets.clear()
  }

  takeRecords(): IntersectionObserverEntry[] {
    return []
  }

  // Tells the observer its targets are now visible, like the browser would.
  fireIntersecting(): void {
    const entries: IntersectionObserverEntry[] = [...this.targets].map((target) => ({
      target,
      isIntersecting: true,
      intersectionRatio: 1,
      time: 0,
      rootBounds: null,
      boundingClientRect: target.getBoundingClientRect(),
      intersectionRect: target.getBoundingClientRect(),
    }))
    this.callback(entries, this)
  }
}

export function installIntersectionObserver(): void {
  window.IntersectionObserver = FakeIntersectionObserver
}

export function resetIntersectionObservers(): void {
  FakeIntersectionObserver.instances = []
}

// Observers that are still connected and watching at least one element.
export function activeObservers(): FakeIntersectionObserver[] {
  return FakeIntersectionObserver.instances.filter((observer) => !observer.disconnected && observer.targets.size > 0)
}

export function allObservers(): FakeIntersectionObserver[] {
  return FakeIntersectionObserver.instances
}

// Simulates the user scrolling the infinite-scroll sentinel into view.
export function scrollSentinelIntoView(): void {
  act(() => {
    activeObservers().forEach((observer) => observer.fireIntersecting())
  })
}
