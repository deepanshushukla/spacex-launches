interface LoadMoreButtonProps {
  isLoading: boolean
  onClick: () => void
}

// While loading, the button uses aria-disabled instead of `disabled` so it keeps
// keyboard focus; clicks are ignored (the hook also guards against duplicates).
export function LoadMoreButton({ isLoading, onClick }: LoadMoreButtonProps) {
  return (
    <button
      type="button"
      className="button button--primary"
      aria-disabled={isLoading}
      onClick={isLoading ? undefined : onClick}
    >
      Load more
    </button>
  )
}
