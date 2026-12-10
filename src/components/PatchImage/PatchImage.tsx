import { useState } from 'react'

const SIZE = 64

interface PatchImageProps {
  url: string | null
  missionName: string | null
}

// The launch thumbnail (SPEC: image.thumbnail_url). Missing or broken images
// fall back to a placeholder instead of the browser's broken-image icon.
export function PatchImage({ url, missionName }: PatchImageProps) {
  // Remember which URL failed, not just "failed": a new URL gets a fresh try.
  const [failedUrl, setFailedUrl] = useState<string | null>(null)

  if (url === null || url === failedUrl) {
    return <PatchPlaceholder />
  }

  return (
    <img
      className="patch"
      src={url}
      alt={missionName === null ? 'Mission patch' : `${missionName} patch`}
      width={SIZE} // fixed size so rows don't jump when images load
      height={SIZE}
      loading="lazy"
      decoding="async"
      onError={() => setFailedUrl(url)}
    />
  )
}

function PatchPlaceholder() {
  return (
    <svg className="patch patch--placeholder" role="img" aria-label="No patch available" viewBox="0 0 64 64" width={SIZE} height={SIZE}>
      <circle cx="32" cy="32" r="30" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" />
      {/* a simple rocket silhouette */}
      <path d="M32 14c5 5 7 12 7 19v9h-14v-9c0-7 2-14 7-19z" fill="currentColor" opacity="0.5" />
      <path d="M25 36l-5 8h5zM39 36l5 8h-5z" fill="currentColor" opacity="0.5" />
    </svg>
  )
}
