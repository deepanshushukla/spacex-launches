import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { activeObservers, scrollSentinelIntoView } from '../../../test/intersectionObserver'
import { LoadMore } from './LoadMore'

describe('LoadMore in button mode (pages 1–10)', () => {
  it('renders a Load more button and nothing to observe', () => {
    render(<LoadMore mode="button" isLoading={false} onLoadMore={vi.fn()} watchKey={3} />)

    expect(screen.getByRole('button', { name: 'Load more' })).toHaveAttribute('aria-disabled', 'false')
    expect(activeObservers()).toHaveLength(0)
  })

  it('calls onLoadMore when clicked', async () => {
    const user = userEvent.setup()
    const onLoadMore = vi.fn()
    render(<LoadMore mode="button" isLoading={false} onLoadMore={onLoadMore} watchKey={3} />)

    await user.click(screen.getByRole('button', { name: 'Load more' }))

    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  it('ignores clicks while loading, but stays focusable (aria-disabled, not disabled)', async () => {
    const user = userEvent.setup()
    const onLoadMore = vi.fn()
    render(<LoadMore mode="button" isLoading onLoadMore={onLoadMore} watchKey={3} />)

    const button = screen.getByRole('button', { name: 'Load more' })
    await user.click(button)

    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).not.toBeDisabled()
    expect(onLoadMore).not.toHaveBeenCalled()
  })
})

describe('LoadMore in scroll mode (page 11 onward)', () => {
  it('renders no button, only an observed sentinel hidden from screen readers', () => {
    const { container } = render(<LoadMore mode="scroll" isLoading={false} onLoadMore={vi.fn()} watchKey={30} />)

    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(container.querySelector('.scroll-sentinel')).toHaveAttribute('aria-hidden', 'true')
    expect(activeObservers()).toHaveLength(1)
  })

  it('calls onLoadMore when the sentinel scrolls into view', () => {
    const onLoadMore = vi.fn()
    render(<LoadMore mode="scroll" isLoading={false} onLoadMore={onLoadMore} watchKey={30} />)

    scrollSentinelIntoView()

    expect(onLoadMore).toHaveBeenCalledTimes(1)
  })

  it('stops observing while loading, and observes again when loading ends', () => {
    const onLoadMore = vi.fn()
    const { rerender } = render(<LoadMore mode="scroll" isLoading onLoadMore={onLoadMore} watchKey={30} />)

    scrollSentinelIntoView()
    expect(activeObservers()).toHaveLength(0)
    expect(onLoadMore).not.toHaveBeenCalled()

    rerender(<LoadMore mode="scroll" isLoading={false} onLoadMore={onLoadMore} watchKey={33} />)

    expect(activeObservers()).toHaveLength(1)
  })

  it('switching from button to scroll mode replaces the button with the sentinel', () => {
    const { rerender } = render(<LoadMore mode="button" isLoading={false} onLoadMore={vi.fn()} watchKey={27} />)

    rerender(<LoadMore mode="scroll" isLoading={false} onLoadMore={vi.fn()} watchKey={30} />)

    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument()
    expect(activeObservers()).toHaveLength(1)
  })
})
