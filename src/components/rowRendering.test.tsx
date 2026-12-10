import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Launch } from '../domain/launch'
import { formatLaunchDate } from '../utils/formatLaunchDate/formatLaunchDate'
import { LaunchCards } from './LaunchCards/LaunchCards'
import { LaunchTable } from './LaunchTable/LaunchTable'

// formatLaunchDate runs once per rendered row, so counting its calls counts row renders.
vi.mock('../utils/formatLaunchDate/formatLaunchDate', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/formatLaunchDate/formatLaunchDate')>()
  return { formatLaunchDate: vi.fn(actual.formatLaunchDate) }
})
const rowRenders = vi.mocked(formatLaunchDate)

function makeLaunches(count: number, offset = 0): Launch[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `launch-${offset + i}`,
    missionName: `Mission ${offset + i}`,
    rocketName: 'Falcon 9',
    net: '2025-12-09T19:16:25Z',
    netPrecision: 'Day',
    details: null,
    thumbnailUrl: null,
  }))
}

describe.each([
  ['LaunchTable', LaunchTable],
  ['LaunchCards', LaunchCards],
])('%s row rendering', (_name, List) => {
  beforeEach(() => {
    rowRenders.mockClear()
  })

  it('renders only the new rows when launches are appended', () => {
    const firstPage = makeLaunches(3)
    const { rerender } = render(<List launches={firstPage} />)
    expect(rowRenders).toHaveBeenCalledTimes(3)

    // Same launch objects for rows 1–3, as the pagination hook provides them.
    rerender(<List launches={[...firstPage, ...makeLaunches(3, 3)]} />)

    expect(rowRenders).toHaveBeenCalledTimes(6)
  })

  it('does not re-render any row when the parent re-renders with the same launches', () => {
    const launches = makeLaunches(30)
    const { rerender } = render(<List launches={launches} />)
    rowRenders.mockClear()

    rerender(<List launches={[...launches]} />)

    expect(rowRenders).not.toHaveBeenCalled()
  })
})
