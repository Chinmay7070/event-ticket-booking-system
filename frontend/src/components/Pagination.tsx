interface PaginationProps {
  page: number;
  totalPages: number;
  disabled?: boolean;
  onPage: (page: number) => void;
}

/** Previous and next. Hidden when everything fits on one page. */
export function Pagination({ page, totalPages, disabled, onPage }: PaginationProps) {
  if (totalPages <= 1 && page === 1) {
    return null;
  }
  return (
    <nav aria-label="Pagination" className="mt-8 flex items-center justify-center gap-4">
      <button
        type="button"
        className="btn-secondary"
        disabled={disabled || page <= 1}
        // From a page past the end, step back to the last real one.
        onClick={() => onPage(Math.max(1, Math.min(page - 1, totalPages)))}
      >
        Previous
      </button>
      <span className="font-medium">
        Page {page} of {Math.max(totalPages, 1)}
      </span>
      <button
        type="button"
        className="btn-secondary"
        disabled={disabled || page >= totalPages}
        onClick={() => onPage(page + 1)}
      >
        Next
      </button>
    </nav>
  );
}
