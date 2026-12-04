import { ChevronLeft, ChevronRight } from 'lucide-react'

export function Pagination({
  total,
  limit,
  offset,
  onPageChange,
}: {
  total: number
  limit: number
  offset: number
  onPageChange: (offset: number) => void
}) {
  const currentPage = Math.floor(offset / limit) + 1
  const pageCount = Math.max(1, Math.ceil(total / limit))
  const firstItem = total === 0 ? 0 : offset + 1
  const lastItem = Math.min(offset + limit, total)

  return (
    <nav className="pagination" aria-label="Pagination">
      <span>
        {firstItem}–{lastItem} of {total}
      </span>
      <div>
        <button
          type="button"
          className="icon-button"
          aria-label="Previous page"
          disabled={currentPage <= 1}
          onClick={() => onPageChange(Math.max(0, offset - limit))}
        >
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
        <span className="page-count">
          Page {currentPage} of {pageCount}
        </span>
        <button
          type="button"
          className="icon-button"
          aria-label="Next page"
          disabled={currentPage >= pageCount}
          onClick={() => onPageChange(offset + limit)}
        >
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      </div>
    </nav>
  )
}
