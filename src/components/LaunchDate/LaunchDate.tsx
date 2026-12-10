import { formatLaunchDate } from '../../utils/formatLaunchDate/formatLaunchDate'
import { FALLBACK } from '../fallbacks'

interface LaunchDateProps {
  net: string | null
  precision: string | null
}

// <time dateTime> keeps the exact machine-readable date next to the friendly text.
export function LaunchDate({ net, precision }: LaunchDateProps) {
  const text = formatLaunchDate(net, precision)
  if (net === null || text === null) {
    return <span className="muted">{FALLBACK.date}</span>
  }
  return <time dateTime={net}>{text}</time>
}
