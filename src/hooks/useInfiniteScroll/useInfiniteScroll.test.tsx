import { render } from '@testing-library/react'
import { StrictMode } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { activeObservers, allObservers, scrollSentinelIntoView } from '../../../test/intersectionObserver'
import { useInfiniteScroll } from './useInfiniteScroll'

interface ProbeProps {
  enabled: boolean
  onReachEnd: () => void
  watchKey?: number
}

function Probe({ enabled, onReachEnd, watchKey = 0 }: ProbeProps) {
  const sentinelRef = useInfiniteScroll<HTMLDivElement>({ enabled, onReachEnd, watchKey })
  return <div ref={sentinelRef} data-testid="sentinel" />
}

describe('useInfiniteScroll', () => {
  it('calls onReachEnd when the sentinel scrolls into view', () => {
    const onReachEnd = vi.fn()
    render(<Probe enabled onReachEnd={onReachEnd} />)

    scrollSentinelIntoView()

    expect(onReachEnd).toHaveBeenCalledTimes(1)
  })

  it('starts loading a little before the sentinel is actually visible', () => {
    render(<Probe enabled onReachEnd={vi.fn()} />)

    expect(activeObservers()[0]?.rootMargin).toBe('200px')
  })

  it('does not observe while disabled', () => {
    const onReachEnd = vi.fn()
    render(<Probe enabled={false} onReachEnd={onReachEnd} />)

    scrollSentinelIntoView()

    expect(activeObservers()).toHaveLength(0)
    expect(onReachEnd).not.toHaveBeenCalled()
  })

  it('disconnects when disabled and reconnects when enabled again', () => {
    const { rerender } = render(<Probe enabled onReachEnd={vi.fn()} />)
    rerender(<Probe enabled={false} onReachEnd={vi.fn()} />)
    expect(activeObservers()).toHaveLength(0)

    rerender(<Probe enabled onReachEnd={vi.fn()} />)

    expect(activeObservers()).toHaveLength(1)
  })

  it('creates a fresh observer when watchKey changes, so a still-visible sentinel fires again', () => {
    const { rerender } = render(<Probe enabled onReachEnd={vi.fn()} watchKey={3} />)
    const first = activeObservers()[0]

    rerender(<Probe enabled onReachEnd={vi.fn()} watchKey={6} />)

    expect(first?.disconnected).toBe(true)
    expect(activeObservers()).toHaveLength(1)
    expect(activeObservers()[0]).not.toBe(first)
  })

  it('calls the latest onReachEnd without re-creating the observer', () => {
    const first = vi.fn()
    const second = vi.fn()
    const { rerender } = render(<Probe enabled onReachEnd={first} />)
    const observer = activeObservers()[0]

    rerender(<Probe enabled onReachEnd={second} />)
    scrollSentinelIntoView()

    expect(activeObservers()[0]).toBe(observer)
    expect(first).not.toHaveBeenCalled()
    expect(second).toHaveBeenCalledTimes(1)
  })

  it('disconnects its observer on unmount', () => {
    const { unmount } = render(<Probe enabled onReachEnd={vi.fn()} />)

    unmount()

    expect(activeObservers()).toHaveLength(0)
    expect(allObservers().every((observer) => observer.disconnected)).toBe(true)
  })

  it('leaves exactly one live observer under Strict Mode double mounting', () => {
    render(
      <StrictMode>
        <Probe enabled onReachEnd={vi.fn()} />
      </StrictMode>,
    )

    expect(activeObservers()).toHaveLength(1)
  })
})
