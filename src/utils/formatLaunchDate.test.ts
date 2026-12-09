// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { formatLaunchDate } from './formatLaunchDate'

const NET = '2025-12-09T19:16:25Z'
// Fixed locale and time zone so the output is the same on every machine.
const options = { locale: 'en-GB', timeZone: 'UTC' }

describe('formatLaunchDate', () => {
  it.each(['Second', 'Minute', 'Hour'])('shows date, time and time zone for %s precision', (precision) => {
    expect(formatLaunchDate(NET, precision, options)).toBe('9 Dec 2025, 19:16 UTC')
  })

  it('shows date and time when the precision is unknown', () => {
    expect(formatLaunchDate(NET, null, options)).toBe('9 Dec 2025, 19:16 UTC')
  })

  it.each(['Day', 'Week'])('shows only the date for %s precision', (precision) => {
    expect(formatLaunchDate(NET, precision, options)).toBe('9 Dec 2025')
  })

  it('shows month and year for Month precision', () => {
    expect(formatLaunchDate(NET, 'Month', options)).toBe('December 2025')
  })

  it.each(['Quarter 1', 'Half 2', 'Year', 'Fiscal Year', 'Decade'])(
    'shows only the year for coarser precision (%s)',
    (precision) => {
      expect(formatLaunchDate(NET, precision, options)).toBe('2025')
    },
  )

  it('converts to the given time zone and labels it', () => {
    expect(formatLaunchDate(NET, 'Second', { locale: 'en-GB', timeZone: 'Asia/Kolkata' })).toBe(
      '10 Dec 2025, 00:46 GMT+5:30',
    )
  })

  it('returns null when there is no date', () => {
    expect(formatLaunchDate(null, 'Second', options)).toBeNull()
  })
})
