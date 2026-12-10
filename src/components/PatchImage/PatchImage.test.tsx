import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PatchImage } from './PatchImage'

describe('PatchImage', () => {
  it('shows the image lazily, with alt text naming the mission and fixed dimensions', () => {
    render(<PatchImage url="https://example.com/patch.jpg" missionName="NROL-77" />)

    const image = screen.getByRole('img', { name: 'NROL-77 patch' })
    expect(image).toHaveAttribute('src', 'https://example.com/patch.jpg')
    expect(image).toHaveAttribute('loading', 'lazy')
    expect(image).toHaveAttribute('width', '64')
    expect(image).toHaveAttribute('height', '64')
  })

  it('shows a placeholder when there is no image URL', () => {
    render(<PatchImage url={null} missionName="NROL-77" />)

    expect(screen.getByRole('img', { name: 'No patch available' })).toBeInTheDocument()
  })

  it('swaps to the placeholder when the image fails to load', () => {
    render(<PatchImage url="https://invalid.example/broken.jpg" missionName="NROL-77" />)

    fireEvent.error(screen.getByRole('img', { name: 'NROL-77 patch' }))

    expect(screen.queryByRole('img', { name: 'NROL-77 patch' })).not.toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'No patch available' })).toBeInTheDocument()
  })

  it('tries again when it receives a different URL after a failure', () => {
    const { rerender } = render(<PatchImage url="https://invalid.example/broken.jpg" missionName="A" />)
    fireEvent.error(screen.getByRole('img', { name: 'A patch' }))

    rerender(<PatchImage url="https://example.com/ok.jpg" missionName="A" />)

    expect(screen.getByRole('img', { name: 'A patch' })).toHaveAttribute('src', 'https://example.com/ok.jpg')
  })

  it('uses a generic alt text when the mission name is missing', () => {
    render(<PatchImage url="https://example.com/patch.jpg" missionName={null} />)

    expect(screen.getByRole('img', { name: 'Mission patch' })).toBeInTheDocument()
  })
})
