import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { setViewportWidth } from '../../../test/matchMedia'
import { useMediaQuery } from './useMediaQuery'

describe('useMediaQuery', () => {
  it('reports whether the query matches', () => {
    setViewportWidth(375)
    const { result } = renderHook(() => useMediaQuery('(max-width: 639px)'))

    expect(result.current).toBe(true)
  })

  it('updates when the viewport changes', () => {
    const { result } = renderHook(() => useMediaQuery('(max-width: 639px)'))
    expect(result.current).toBe(false)

    act(() => setViewportWidth(375))

    expect(result.current).toBe(true)
  })
})
