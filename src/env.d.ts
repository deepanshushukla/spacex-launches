// Types for the variables we read from .env.* files via import.meta.env.
interface ImportMetaEnv {
  readonly VITE_API_BASE_URL: string
  readonly VITE_PERSIST_LAUNCH_CACHE?: string // "true" turns on the persistent launch cache
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
