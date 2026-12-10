import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { useRocketFromUrl } from './useRocketFromUrl'

function setUrl(path: string) {
  window.history.replaceState(null, '', path)
}

const ROCKETS = ['Falcon 9', 'Falcon Heavy', 'Starship']

describe('useRocketFromUrl', () => {
  afterEach(() => setUrl('/'))

  it('starts with All Rockets (null) when the URL has no rocket', () => {
    const { result } = renderHook(() => useRocketFromUrl(ROCKETS))

    expect(result.current[0]).toBeNull()
    expect(window.location.search).toBe('')
  })

  it('starts with the rocket named in the URL (a shared link)', () => {
    setUrl('/?rocket=Falcon%20Heavy')

    const { result } = renderHook(() => useRocketFromUrl(ROCKETS))

    expect(result.current[0]).toBe('Falcon Heavy')
  })

  it('writes the selected rocket to the URL, and removes it for All Rockets', () => {
    const { result } = renderHook(() => useRocketFromUrl(ROCKETS))

    act(() => result.current[1]('Starship'))
    expect(new URLSearchParams(window.location.search).get('rocket')).toBe('Starship')

    act(() => result.current[1](null))
    expect(window.location.search).toBe('')
  })

  it('keeps other query parameters and the path untouched', () => {
    setUrl('/launches?utm_source=mail')
    const { result } = renderHook(() => useRocketFromUrl(ROCKETS))

    act(() => result.current[1]('Falcon 9'))

    expect(window.location.pathname).toBe('/launches')
    const params = new URLSearchParams(window.location.search)
    expect(params.get('utm_source')).toBe('mail')
    expect(params.get('rocket')).toBe('Falcon 9')
  })

  it('round-trips names with spaces and URL special characters', () => {
    const name = 'Falcon 9 / Block 5 & More?'
    const first = renderHook(() => useRocketFromUrl([name]))
    act(() => first.result.current[1](name))
    first.unmount()

    const { result } = renderHook(() => useRocketFromUrl([name]))

    expect(result.current[0]).toBe(name)
  })

  it('does not add browser history entries when the filter changes', () => {
    const { result } = renderHook(() => useRocketFromUrl(ROCKETS))
    const before = window.history.length

    act(() => result.current[1]('Starship'))
    act(() => result.current[1]('Falcon 9'))

    expect(window.history.length).toBe(before)
  })

  it('keeps an unrecognised rocket while the rocket list is not known yet', () => {
    setUrl('/?rocket=Falcon%20Heavy')

    const { result } = renderHook(() => useRocketFromUrl(undefined))

    expect(result.current[0]).toBe('Falcon Heavy')
  })

  it('falls back to All Rockets, and cleans the URL, when the rocket does not exist', () => {
    setUrl('/?rocket=Nope')
    const { result, rerender } = renderHook(({ known }) => useRocketFromUrl(known), {
      initialProps: { known: undefined as string[] | undefined },
    })
    expect(result.current[0]).toBe('Nope') // list still loading

    rerender({ known: ROCKETS })

    expect(result.current[0]).toBeNull()
    expect(window.location.search).toBe('')
  })
})
