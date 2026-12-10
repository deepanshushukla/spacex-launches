// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { ApiError } from '../../api/errors/errors'
import { errorMessage } from './errorMessage'

describe('errorMessage', () => {
  it('explains rate limiting (HTTP 429) and asks the user to wait', () => {
    expect(errorMessage(new ApiError('rate-limit', 'x', 429))).toBe(
      'The launch service is limiting requests (HTTP 429). Wait a few minutes, then try again.',
    )
  })

  it('explains server errors with their status', () => {
    expect(errorMessage(new ApiError('server', 'x', 503))).toBe(
      'The launch service is having problems (HTTP 503). Try again shortly.',
    )
  })

  it('explains network failures', () => {
    expect(errorMessage(new ApiError('network', 'x'))).toBe(
      "Couldn't reach the launch service. Check your connection and try again.",
    )
  })

  it.each([
    ['an invalid response', new ApiError('invalid-response', 'x')],
    ['another HTTP error', new ApiError('http', 'x', 404)],
    ['a non-ApiError', new Error('boom')],
  ])('uses a generic message for %s', (_label, error) => {
    expect(errorMessage(error)).toBe('Something went wrong while loading launches. Try again.')
  })
})
