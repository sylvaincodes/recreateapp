import { BadRequestException } from "@nestjs/common";

export interface CursorPage<T> {
  items: T[];
  nextCursor: string | null;
}

export function parsePagination(
  limitRaw: string | undefined,
  cursor: string | undefined,
  defaultLimit: number,
): { limit: number; cursor?: string } {
  const parsed = limitRaw === undefined ? defaultLimit : Number.parseInt(limitRaw, 10);

  if (!Number.isFinite(parsed) || parsed < 1) {
    throw new BadRequestException("limit must be a positive integer");
  }

  return {
    limit: Math.min(parsed, 100),
    cursor: cursor?.trim() || undefined,
  };
}

export function toCursorPage<T extends { id: string }>(
  rows: T[],
  limit: number,
): CursorPage<T> {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;

  return {
    items,
    nextCursor: hasMore ? (items[items.length - 1]?.id ?? null) : null,
  };
}
