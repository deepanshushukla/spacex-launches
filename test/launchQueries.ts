import { screen, within } from '@testing-library/react'

// Shared queries for reading launches off the screen, whichever layout is shown.
export const TABLE_NAME = 'SpaceX launches'

// Waits until launches are rendered (table on desktop, cards on mobile).
export async function waitForLaunches(): Promise<void> {
  await screen.findAllByTestId('launch-mission')
}

// Mission names of the launches on screen, in order.
export function shownMissions(): string[] {
  return screen.getAllByTestId('launch-mission').map((element) => element.textContent ?? '')
}

export function launchTable(): HTMLElement {
  return screen.getByRole('table', { name: TABLE_NAME })
}

export function bodyRows(): HTMLElement[] {
  // Row 0 is the header row.
  return within(launchTable()).getAllByRole('row').slice(1)
}
