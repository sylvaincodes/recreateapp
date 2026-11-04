"use client"

import { useCallback, useEffect, useRef, useState } from "react"

export interface CursorPage<T, TMeta = unknown> {
  items: T[]
  nextCursor: string | null
  meta?: TMeta
}

interface UseCursorPaginationOptions<T, TMeta = unknown> {
  fetchPage: (params: {
    cursor?: string
    limit: number
  }) => Promise<CursorPage<T, TMeta>>
  pageSize?: number
  queryKey?: string
}

export function useCursorPagination<T, TMeta = unknown>({
  fetchPage,
  pageSize = 10,
  queryKey = "",
}: UseCursorPaginationOptions<T, TMeta>) {
  const [items, setItems] = useState<T[]>([])
  const [meta, setMeta] = useState<TMeta | undefined>()
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [history, setHistory] = useState<Array<string | undefined>>([undefined])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<unknown>(null)
  const requestId = useRef(0)
  const fetchRef = useRef(fetchPage)

  useEffect(() => {
    fetchRef.current = fetchPage
  }, [fetchPage])

  const load = useCallback(
    async (cursor?: string) => {
      const request = ++requestId.current
      setLoading(true)
      setError(null)

      try {
        const page = await fetchRef.current({ cursor, limit: pageSize })
        if (request !== requestId.current) return
        setItems(page.items)
        setNextCursor(page.nextCursor)
        setMeta(page.meta)
      } catch (caught) {
        if (request !== requestId.current) return
        setError(caught)
        setItems([])
        setNextCursor(null)
        setMeta(undefined)
      } finally {
        if (request === requestId.current) {
          setLoading(false)
        }
      }
    },
    [pageSize],
  )

  useEffect(() => {
    // Reset the cursor trail whenever the server-side filters change.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHistory([undefined])
    void load(undefined)
  }, [load, queryKey])

  const currentCursor = history[history.length - 1]

  const next = useCallback(() => {
    if (!nextCursor || loading) return
    const cursor = nextCursor
    setHistory((current) => [...current, cursor])
    void load(cursor)
  }, [load, loading, nextCursor])

  const previous = useCallback(() => {
    if (history.length <= 1 || loading) return
    const previousHistory = history.slice(0, -1)
    setHistory(previousHistory)
    void load(previousHistory[previousHistory.length - 1])
  }, [history, load, loading])

  const refresh = useCallback(() => {
    void load(currentCursor)
  }, [currentCursor, load])

  return {
    items,
    meta,
    loading,
    error,
    page: history.length,
    hasNext: Boolean(nextCursor),
    hasPrevious: history.length > 1,
    next,
    previous,
    refresh,
  }
}
