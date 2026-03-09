import type { D1Database, D1Result } from "@cloudflare/workers-types";

export interface PaginationParams {
  limit: number;
  cursor?: string; // base64-encoded created_at timestamp
  direction?: "next" | "prev";
}

export interface PaginatedResult<T> {
  data: T[];
  pagination: {
    hasMore: boolean;
    nextCursor: string | null;
    prevCursor: string | null;
    total?: number;
  };
}

export function parsePaginationParams(url: URL, defaultLimit = 20, maxLimit = 100): PaginationParams {
  const limitRaw = parseInt(url.searchParams.get("limit") || String(defaultLimit), 10);
  const limit = Math.min(Math.max(1, limitRaw), maxLimit);
  const cursor = url.searchParams.get("cursor") || undefined;
  const direction = (url.searchParams.get("direction") === "prev" ? "prev" : "next") as "next" | "prev";
  return { limit, cursor, direction };
}

export function decodeCursor(cursor: string): string {
  try {
    return atob(cursor);
  } catch {
    return "";
  }
}

export function encodeCursor(value: string): string {
  return btoa(value);
}

export function buildPaginatedResponse<T extends Record<string, any>>(
  rows: T[],
  params: PaginationParams,
  dateField: string = "created_at"
): PaginatedResult<T> {
  const hasMore = rows.length > params.limit;
  const data = hasMore ? rows.slice(0, params.limit) : rows;

  const nextCursor = hasMore && data.length > 0
    ? encodeCursor(String(data[data.length - 1][dateField]))
    : null;

  const prevCursor = data.length > 0 && params.cursor
    ? encodeCursor(String(data[0][dateField]))
    : null;

  return {
    data,
    pagination: { hasMore, nextCursor, prevCursor },
  };
}
