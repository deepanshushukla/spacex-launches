import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { bodyRows, launchTable } from '../../../test/launchQueries'
import type { Launch } from '../../domain/launch'
import { formatLaunchDate } from '../../utils/formatLaunchDate/formatLaunchDate'
import { LaunchTable } from './LaunchTable'

const complete: Launch = {
  id: 'a',
  missionName: 'NROL-77',
  rocketName: 'Falcon 9',
  net: '2025-12-09T19:16:25Z',
  netPrecision: 'Day',
  details: 'Classified payload.',
  thumbnailUrl: 'https://example.com/patch.jpg',
}

const empty: Launch = {
  id: 'b',
  missionName: null,
  rocketName: null,
  net: null,
  netPrecision: null,
  details: null,
  thumbnailUrl: null,
}

// Formatted in the test runner's locale, exactly as the component does it.
const expectedDate = formatLaunchDate(complete.net, complete.netPrecision) ?? ''

describe('LaunchTable', () => {
  it('is a captioned table with the five SPEC columns, in order', () => {
    render(<LaunchTable launches={[complete]} />)

    const headers = within(launchTable()).getAllByRole('columnheader').map((th) => th.textContent)
    expect(headers).toEqual(['Mission Name', 'Rocket Name', 'Launch Date', 'Details', 'Patch'])
  })

  it('renders one row per launch, with the mission name as the row header', () => {
    render(<LaunchTable launches={[complete, { ...complete, id: 'c', missionName: 'Other' }]} />)

    expect(bodyRows()).toHaveLength(2)
    expect(within(launchTable()).getAllByRole('rowheader').map((th) => th.textContent)).toEqual([
      'NROL-77',
      'Other',
    ])
  })

  it('shows every field of a complete launch', () => {
    render(<LaunchTable launches={[complete]} />)

    const [row] = bodyRows()
    if (!row) throw new Error('expected a row')
    const cells = within(row).getAllByRole('cell')
    expect(cells[0]).toHaveTextContent('Falcon 9')
    expect(within(cells[1] as HTMLElement).getByText(expectedDate).tagName).toBe('TIME')
    expect(within(cells[1] as HTMLElement).getByText(expectedDate)).toHaveAttribute(
      'datetime',
      '2025-12-09T19:16:25Z',
    )
    expect(cells[2]).toHaveTextContent('Classified payload.')
    expect(within(cells[3] as HTMLElement).getByRole('img', { name: 'NROL-77 patch' })).toBeInTheDocument()
  })

  it('shows fallbacks for every missing field', () => {
    render(<LaunchTable launches={[empty]} />)

    const [row] = bodyRows()
    if (!row) throw new Error('expected a row')
    expect(within(row).getByRole('rowheader')).toHaveTextContent('Unknown mission')
    const cells = within(row).getAllByRole('cell')
    expect(cells[0]).toHaveTextContent('—') // rocket
    expect(cells[1]).toHaveTextContent('Date TBD')
    expect(cells[2]).toHaveTextContent('No details available.')
    expect(within(cells[3] as HTMLElement).getByRole('img', { name: 'No patch available' })).toBeInTheDocument()
  })

  it('lets the table scroll sideways inside its own focusable region on narrow screens', () => {
    render(<LaunchTable launches={[complete]} />)

    const region = screen.getByRole('region', { name: 'SpaceX launches' })
    expect(region).toContainElement(launchTable())
    expect(region).toHaveAttribute('tabindex', '0') // keyboard users can scroll it
  })
})
