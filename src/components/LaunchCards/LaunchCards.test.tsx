import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { Launch } from '../../domain/launch'
import { formatLaunchDate } from '../../utils/formatLaunchDate/formatLaunchDate'
import { LaunchCards } from './LaunchCards'

const complete: Launch = {
  id: 'a',
  missionName: 'NROL-77',
  rocketName: 'Falcon 9',
  net: '2025-12-09T19:16:25Z',
  netPrecision: 'Day',
  details: 'Classified payload.',
  thumbnailUrl: 'https://example.com/patch.jpg',
}

// Formatted in the test runner's locale, exactly as the component does it.
const expectedDate = formatLaunchDate(complete.net, complete.netPrecision) ?? ''

describe('LaunchCards', () => {
  it('renders a labelled list with one card per launch', () => {
    render(<LaunchCards launches={[complete, { ...complete, id: 'b', missionName: 'Other' }]} />)

    const list = screen.getByRole('list', { name: 'SpaceX launches' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(2)
    expect(within(list).getAllByRole('article')).toHaveLength(2)
  })

  it('shows every field, labelled, on a card', () => {
    render(<LaunchCards launches={[complete]} />)

    const card = screen.getByRole('article')
    expect(within(card).getByRole('heading', { name: 'NROL-77' })).toBeInTheDocument()
    expect(within(card).getByText('Rocket Name')).toBeInTheDocument()
    expect(within(card).getByText('Falcon 9')).toBeInTheDocument()
    expect(within(card).getByText('Launch Date')).toBeInTheDocument()
    expect(within(card).getByText(expectedDate)).toHaveAttribute('datetime', '2025-12-09T19:16:25Z')
    expect(within(card).getByText('Classified payload.')).toBeInTheDocument()
    expect(within(card).getByRole('img', { name: 'NROL-77 patch' })).toBeInTheDocument()
  })

  it('shows fallbacks for missing fields', () => {
    const empty: Launch = {
      id: 'b',
      missionName: null,
      rocketName: null,
      net: null,
      netPrecision: null,
      details: null,
      thumbnailUrl: null,
    }
    render(<LaunchCards launches={[empty]} />)

    const card = screen.getByRole('article')
    expect(within(card).getByRole('heading', { name: 'Unknown mission' })).toBeInTheDocument()
    expect(within(card).getByText('—')).toBeInTheDocument()
    expect(within(card).getByText('Date TBD')).toBeInTheDocument()
    expect(within(card).getByText('No details available.')).toBeInTheDocument()
    expect(within(card).getByRole('img', { name: 'No patch available' })).toBeInTheDocument()
  })
})
