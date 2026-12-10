import type { ReactNode } from 'react'

interface StatusMessageProps {
  kind: 'loading' | 'info' | 'error'
  children: ReactNode
  onRetry?: () => void
}

// Loading, informational and error messages, announced to screen readers:
// errors use role="alert" (interrupts), everything else role="status" (polite).
export function StatusMessage({ kind, children, onRetry }: StatusMessageProps) {
  return (
    <div role={kind === 'error' ? 'alert' : 'status'} className={`status status--${kind}`}>
      {kind === 'loading' && <span className="spinner" aria-hidden="true" />}
      <div className="status__text">{children}</div>
      {onRetry && (
        <button type="button" className="button" onClick={onRetry}>
          Retry
        </button>
      )}
    </div>
  )
}
