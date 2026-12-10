// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { ApiLaunch } from '../api/types/types'
import { toLaunch } from './launch'

const complete: ApiLaunch = {
  id: 'abc',
  net: '2025-12-09T19:16:25Z',
  net_precision: { name: 'Second' },
  mission: { name: 'NROL-77', description: 'Classified payload.' },
  rocket: { configuration: { name: 'Falcon 9' } },
  image: { thumbnail_url: 'https://example.com/thumb.jpg' },
}

describe('toLaunch', () => {
  it('maps every field the table needs', () => {
    expect(toLaunch(complete)).toEqual({
      id: 'abc',
      missionName: 'NROL-77',
      rocketName: 'Falcon 9',
      net: '2025-12-09T19:16:25Z',
      netPrecision: 'Second',
      details: 'Classified payload.',
      thumbnailUrl: 'https://example.com/thumb.jpg',
    })
  })

  it('returns nulls when nested objects are null or missing', () => {
    expect(toLaunch({ id: 'abc', mission: null, rocket: null, image: null })).toEqual({
      id: 'abc',
      missionName: null,
      rocketName: null,
      net: null,
      netPrecision: null,
      details: null,
      thumbnailUrl: null,
    })
  })

  it('returns null for a rocket without a configuration', () => {
    expect(toLaunch({ ...complete, rocket: { configuration: null } }).rocketName).toBeNull()
  })

  it('treats empty and whitespace-only strings as missing', () => {
    const launch = toLaunch({
      ...complete,
      mission: { name: '  ', description: '' },
      image: { thumbnail_url: '' },
    })

    expect(launch).toMatchObject({ missionName: null, details: null, thumbnailUrl: null })
  })

  it('treats an unparseable date as missing', () => {
    expect(toLaunch({ ...complete, net: 'not-a-date' }).net).toBeNull()
  })

  it('treats non-string leaf values as missing instead of rendering them', () => {
    // Simulates the API changing a field's type; the guard only checks the envelope and ids.
    const odd = JSON.parse('{"id":"abc","mission":{"name":42},"image":{"thumbnail_url":true}}') as ApiLaunch

    expect(toLaunch(odd)).toMatchObject({ missionName: null, thumbnailUrl: null })
  })
})
