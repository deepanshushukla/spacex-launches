// App-wide constants. The base URL comes from .env.<mode> (see CLAUDE.md "API host").
const baseUrl = import.meta.env.VITE_API_BASE_URL
if (!baseUrl) {
  throw new Error('VITE_API_BASE_URL is not set. Add it to the .env file for this mode.')
}

export const API_BASE_URL: string = baseUrl

// SPEC amendment A1: one API request returns 30 launches (the UI shows them 3 at a time).
export const API_BATCH_SIZE = 30

export const MANUFACTURER = 'SpaceX'
