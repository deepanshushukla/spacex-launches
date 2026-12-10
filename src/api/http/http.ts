import { ApiError } from '../errors/errors'

function isAbortError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'AbortError'
}

// GETs a URL and returns its JSON body as `unknown`; callers must validate it.
// Failures become an ApiError. An abort is rethrown unchanged because a
// cancelled request is not an API failure and must not be shown to the user.
export async function fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
  let response: Response
  try {
    response = await fetch(url, { signal })
  } catch (error) {
    if (isAbortError(error)) throw error
    throw new ApiError('network', 'Could not reach the server.')
  }

  if (response.status === 429) {
    throw new ApiError('rate-limit', 'Too many requests.', response.status)
  }
  if (response.status >= 500) {
    throw new ApiError('server', `Server error (${response.status}).`, response.status)
  }
  if (!response.ok) {
    throw new ApiError('http', `Request failed (${response.status}).`, response.status)
  }

  try {
    const body: unknown = await response.json()
    return body
  } catch (error) {
    if (isAbortError(error)) throw error
    throw new ApiError('invalid-response', 'The server sent a response that is not JSON.', response.status)
  }
}
