import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { fixtures } from '../test/fixtures'
import { jsonResponse, stubFetch } from '../test/mockFetch'
import App from './App'

describe('App', () => {
  it('renders the page heading', () => {
    stubFetch().mockResolvedValue(jsonResponse(fixtures.launcherConfigurations))
    render(<App />)

    expect(
      screen.getByRole('heading', { level: 1, name: 'SpaceX Launch Explorer' }),
    ).toBeInTheDocument()
  })

  it('fills the rocket dropdown from the launcher configurations API', async () => {
    stubFetch().mockResolvedValue(jsonResponse(fixtures.launcherConfigurations))
    render(<App />)

    expect(screen.getByRole('status')).toHaveTextContent('Loading rockets')
    expect(await screen.findByRole('option', { name: 'Falcon Heavy' })).toBeInTheDocument()
    expect(screen.getAllByRole('option')).toHaveLength(7) // All Rockets + 6 names
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('keeps All Rockets usable and explains when the rocket list fails to load', async () => {
    stubFetch().mockResolvedValue(jsonResponse({ detail: 'Throttled' }, 429))
    render(<App />)

    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't load the rocket list")
    expect(screen.getAllByRole('option').map((option) => option.textContent)).toEqual(['All Rockets'])
  })
})
