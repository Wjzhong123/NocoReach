import { ApiError } from '@nocobase/app-server/router';
import { z } from 'zod';

/** Opaque cursor over the projected array index; never a database offset. */
export function encodeLepsCursor(index: number): string {
  return Buffer.from(`leps:${index}`, 'utf8').toString('base64url');
}

export function decodeLepsCursor(token: string | undefined): number {
  if (!token) return 0;
  try {
    const parsed = Buffer.from(token, 'base64url').toString('utf8');
    const match = /^leps:(\d+)$/.exec(parsed);
    if (!match) throw new Error('invalid cursor');
    const index = Number(match[1]);
    if (!Number.isSafeInteger(index) || index < 0)
      throw new Error('invalid cursor');
    return index;
  } catch {
    throw new ApiError({
      status: 'INVALID_ARGUMENT',
      reason: 'INVALID_PAGE_TOKEN',
      domain: 'nocoreach',
      message: 'Invalid LEPS page token.',
    });
  }
}

export function lepsPage<T>(
  rows: T[],
  { pageSize, pageToken }: { pageSize: number; pageToken?: string },
  projectionVersion: string,
) {
  const offset = decodeLepsCursor(pageToken);
  const items = rows.slice(offset, offset + pageSize);
  const next = offset + pageSize;
  return {
    data: items,
    meta: {
      total: rows.length,
      ...(next < rows.length ? { nextPageToken: encodeLepsCursor(next) } : {}),
      projectionVersion,
    },
  };
}

export function lepsNotFound(reason: string, message: string): ApiError {
  return new ApiError({
    status: 'NOT_FOUND',
    reason,
    domain: 'nocoreach',
    message,
  });
}

export function lepsTimestamp(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function lepsStrings(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is string =>
      typeof item === 'string' && item.trim().length > 0,
  );
}

export function lepsString(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function lepsParse<T extends z.ZodTypeAny>(
  schema: T,
  value: unknown,
): z.infer<T> {
  return schema.parse(value);
}
