import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RocketFilter } from './RocketFilter'

const rockets = ['Falcon 9', 'Falcon Heavy', 'Starship']

function renderFilter(value: string | null = null) {
  const onChange = vi.fn<(rocket: string | null) => void>()
  render(<RocketFilter rockets={rockets} value={value} onChange={onChange} />)
  return { onChange, select: screen.getByRole('combobox', { name: 'Rocket' }) }
}

describe('RocketFilter', () => {
  it('lists All Rockets first, then every rocket it is given', () => {
    renderFilter()

    const options = screen.getAllByRole('option').map((option) => option.textContent)
    expect(options).toEqual(['All Rockets', 'Falcon 9', 'Falcon Heavy', 'Starship'])
  })

  it('shows All Rockets as selected when the value is null', () => {
    const { select } = renderFilter(null)

    expect(screen.getByRole('option', { name: 'All Rockets' })).toHaveProperty('selected', true)
    expect(select).toHaveDisplayValue('All Rockets')
  })

  it('shows the selected rocket', () => {
    const { select } = renderFilter('Falcon Heavy')

    expect(select).toHaveDisplayValue('Falcon Heavy')
  })

  it('calls onChange with the rocket name when a rocket is selected', async () => {
    const user = userEvent.setup()
    const { onChange, select } = renderFilter()

    await user.selectOptions(select, 'Falcon Heavy')

    expect(onChange).toHaveBeenCalledExactlyOnceWith('Falcon Heavy')
  })

  it('calls onChange with null when switching back to All Rockets', async () => {
    const user = userEvent.setup()
    const { onChange, select } = renderFilter('Starship')

    await user.selectOptions(select, 'All Rockets')

    expect(onChange).toHaveBeenCalledExactlyOnceWith(null)
  })

  it('is reachable with the Tab key and has a visible label', async () => {
    const user = userEvent.setup()
    const { select } = renderFilter()

    await user.tab()

    expect(select).toHaveFocus()
    expect(screen.getByText('Rocket')).toBeVisible()
  })

  it('still offers All Rockets when no rockets are available', () => {
    render(<RocketFilter rockets={[]} value={null} onChange={vi.fn()} />)

    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['All Rockets'])
  })
})

describe('RocketFilter with a rocket that is not in the list', () => {
  it('still shows the selected rocket (e.g. from a shared link while the list is loading or failed)', () => {
    render(<RocketFilter rockets={[]} value="Falcon Heavy" onChange={vi.fn()} />)

    expect(screen.getByRole('combobox', { name: 'Rocket' })).toHaveDisplayValue('Falcon Heavy')
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['All Rockets', 'Falcon Heavy'])
  })

  it('does not duplicate a selected rocket that is in the list', () => {
    render(<RocketFilter rockets={['Falcon 9', 'Starship']} value="Starship" onChange={vi.fn()} />)

    expect(screen.getAllByRole('option')).toHaveLength(3)
  })
})
