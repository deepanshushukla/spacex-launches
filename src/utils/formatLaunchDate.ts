// Formats a launch's `net` (No Earlier Than) date for display.
//
// `net_precision` says how exact the date is. Showing "19:16" for a launch the
// API only knows to the month would be misleading, so the precision decides how
// much we show. Locale and time zone default to the user's; tests pass fixed ones.

interface FormatOptions {
  locale?: string
  timeZone?: string
}

const DAY_PRECISIONS = new Set(['Day', 'Week'])
// Quarter 1–4, Half 1–2, Year, Fiscal Year, Decade.
const YEAR_ONLY_PRECISION = /^(Quarter|Half|Year|Fiscal|Decade)/

function fieldsFor(precision: string | null): Intl.DateTimeFormatOptions {
  if (precision !== null && DAY_PRECISIONS.has(precision)) {
    return { year: 'numeric', month: 'short', day: 'numeric' }
  }
  if (precision === 'Month') {
    return { year: 'numeric', month: 'long' }
  }
  if (precision !== null && YEAR_ONLY_PRECISION.test(precision)) {
    return { year: 'numeric' }
  }
  // Second / Minute / Hour, a missing precision, or one we don't recognise:
  // show everything rather than hide information.
  return {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short', // a time without its zone is ambiguous
  }
}

// Returns null when there is no date; the UI shows its own fallback text.
export function formatLaunchDate(
  net: string | null,
  precision: string | null,
  { locale, timeZone }: FormatOptions = {},
): string | null {
  if (net === null) return null
  return new Intl.DateTimeFormat(locale, { ...fieldsFor(precision), timeZone }).format(new Date(net))
}
