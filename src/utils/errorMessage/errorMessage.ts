import { ApiError } from '../../api/errors/errors'

// A user-facing explanation for a failed launch request.
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    switch (error.kind) {
      case 'rate-limit':
        return 'The launch service is limiting requests (HTTP 429). Wait a few minutes, then try again.'
      case 'server':
        return `The launch service is having problems (HTTP ${error.status ?? '5xx'}). Try again shortly.`
      case 'network':
        return "Couldn't reach the launch service. Check your connection and try again."
      case 'http':
      case 'invalid-response':
        break
    }
  }
  return 'Something went wrong while loading launches. Try again.'
}
