// Every API failure the UI can show is one of these kinds.
export type ApiErrorKind =
  | 'network' // the request never got a response (offline, DNS, CORS)
  | 'rate-limit' // HTTP 429
  | 'server' // HTTP 5xx
  | 'http' // any other non-2xx status
  | 'invalid-response' // body is not JSON or not the shape we expect

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  // HTTP status when there was a response, otherwise null.
  readonly status: number | null

  constructor(kind: ApiErrorKind, message: string, status: number | null = null) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}
