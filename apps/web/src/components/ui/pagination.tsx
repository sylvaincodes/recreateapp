"use client"

import { Button } from "./button"

interface PaginationProps {
  page: number
  hasPrevious: boolean
  hasNext: boolean
  loading?: boolean
  onPrevious: () => void
  onNext: () => void
}

export function Pagination({
  page,
  hasPrevious,
  hasNext,
  loading = false,
  onPrevious,
  onNext,
}: PaginationProps) {
  if (!hasPrevious && !hasNext && page === 1) {
    return null
  }

  return (
    <nav
      aria-label="Pagination"
      className="flex items-center justify-between gap-4 border-t border-border pt-4"
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onPrevious}
        disabled={!hasPrevious || loading}
      >
        Previous
      </Button>
      <span className="text-sm text-muted-foreground">Page {page}</span>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={onNext}
        disabled={!hasNext || loading}
      >
        Next
      </Button>
    </nav>
  )
}
