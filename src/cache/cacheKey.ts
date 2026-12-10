// Turns a request URL into a cache key.
//
// The URL already holds everything that identifies the request: the endpoint,
// the rocket filter, the page size (`limit`) and the offset. But the URL we build and the
// API's `next` URL can describe the same request differently (parameter order,
// %20 vs + for a space), so we normalise: sort the parameters and re-serialise.
export function cacheKeyFromUrl(url: string): string {
  const parsed = new URL(url)
  parsed.searchParams.sort()
  return parsed.toString()
}
