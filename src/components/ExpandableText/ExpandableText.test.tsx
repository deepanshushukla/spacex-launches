import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ExpandableText } from './ExpandableText'

const LONG_TEXT = 'A long mission description that does not fit in three lines. '.repeat(8).trim()

// jsdom has no layout, so every element measures 0 × 0. Make the clamped
// paragraph report more content (scrollHeight) than it shows (clientHeight).
function simulateOverflow(overflows: boolean) {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(72)
  vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(overflows ? 200 : 72)
}

describe('ExpandableText', () => {
  // The height stubs patch HTMLElement.prototype; undo them so no other test sees them.
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('shows short text without a toggle', () => {
    simulateOverflow(false)
    render(<ExpandableText text="Classified payload." label="NROL-77" />)

    expect(screen.getByText('Classified payload.')).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('offers "Show more" when the text is cut off, naming the launch for screen readers', () => {
    simulateOverflow(true)
    render(<ExpandableText text={LONG_TEXT} label="Flight 12" />)

    const button = screen.getByRole('button', { name: 'Show more details for Flight 12' })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(screen.getByText(LONG_TEXT)).toHaveClass('details')
    expect(screen.getByText(LONG_TEXT)).not.toHaveClass('details--expanded')
  })

  it('shows the full text on "Show more" and collapses again on "Show less"', async () => {
    const user = userEvent.setup()
    simulateOverflow(true)
    render(<ExpandableText text={LONG_TEXT} label="Flight 12" />)

    await user.click(screen.getByRole('button', { name: 'Show more details for Flight 12' }))

    const less = screen.getByRole('button', { name: 'Show less details for Flight 12' })
    expect(less).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText(LONG_TEXT)).toHaveClass('details--expanded')

    await user.click(less)

    expect(screen.getByRole('button', { name: 'Show more details for Flight 12' })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
    expect(screen.getByText(LONG_TEXT)).not.toHaveClass('details--expanded')
  })

  it('points the toggle at the text it controls', () => {
    simulateOverflow(true)
    render(<ExpandableText text={LONG_TEXT} label="Flight 12" />)

    const controlled = screen.getByRole('button').getAttribute('aria-controls')
    expect(controlled).toBeTruthy()
    expect(screen.getByText(LONG_TEXT)).toHaveAttribute('id', controlled)
  })

  it('works from the keyboard', async () => {
    const user = userEvent.setup()
    simulateOverflow(true)
    render(<ExpandableText text={LONG_TEXT} label="Flight 12" />)

    await user.tab()
    await user.keyboard('{Enter}')

    expect(screen.getByRole('button', { name: 'Show less details for Flight 12' })).toHaveFocus()
  })
})
