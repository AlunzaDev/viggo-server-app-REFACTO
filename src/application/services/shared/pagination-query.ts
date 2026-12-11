import { CustomError } from "../../../domain/errors/custom.error";

export interface PaginationDateQuery {
  page?: unknown;
  limit?: unknown;
  from?: unknown;
  to?: unknown;
}

export interface ParsedPaginationDateQuery {
  page: number;
  limit: number;
  from?: number;
  to?: number;
}

export type PaginatedResult<TItemsKey extends string, TItem> = Record<
  TItemsKey,
  TItem[]
> & {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  items: TItem[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};

export const parsePaginationDateQuery = (
  query: PaginationDateQuery,
): ParsedPaginationDateQuery => ({
  page: parsePositiveInteger(query.page, "page", 1, 1, 500),
  limit: parsePositiveInteger(query.limit, "limit", 20, 1, 100),
  from: parseDateOrMillis(query.from, "from", false),
  to: parseDateOrMillis(query.to, "to", true),
});

export const buildPaginatedResponse = <TItemsKey extends string, TItem>(
  itemsKey: TItemsKey,
  items: TItem[],
  total: number,
  page: number,
  limit: number,
): PaginatedResult<TItemsKey, TItem> => {
  const totalPages = Math.ceil(total / limit);

  return {
    [itemsKey]: items,
    total,
    page,
    limit,
    totalPages,
    items,
    pagination: {
      total,
      page,
      limit,
      totalPages,
    },
  } as PaginatedResult<TItemsKey, TItem>;
};

export interface ListResponse<TItem> {
  items: TItem[];
  total: number;
}

/** Without `page`/`limit` the whole list; with them, one page. `total` always counts the whole list. */
export const listResponse = <TItem>(items: TItem[], query: PaginationDateQuery = {}): ListResponse<TItem> => {
  if (query.page === undefined && query.limit === undefined) return { items, total: items.length };
  const { page, limit } = parsePaginationDateQuery({ page: query.page, limit: query.limit });
  return { items: paginateArray(items, page, limit), total: items.length };
};

export const paginateArray = <TItem>(
  items: TItem[],
  page: number,
  limit: number,
): TItem[] => items.slice((page - 1) * limit, page * limit);

const parsePositiveInteger = (
  value: unknown,
  field: string,
  fallback: number,
  min: number,
  max: number,
) => {
  if (value === undefined) return fallback;

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < min || parsed > max) {
    throw CustomError.badRequest(
      `'${field}' debe ser un entero entre ${min} y ${max}`,
    );
  }

  return parsed;
};

const parseDateOrMillis = (
  value: unknown,
  field: string,
  endOfDay: boolean,
): number | undefined => {
  if (value === undefined) return undefined;
  if (typeof value !== "string") {
    throw CustomError.badRequest(
      `'${field}' debe ser epoch millis o fecha YYYY-MM-DD`,
    );
  }

  const trimmed = value.trim();
  if (/^\d+$/.test(trimmed)) {
    const parsed = Number(trimmed);
    if (Number.isSafeInteger(parsed) && parsed >= 0) return parsed;
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const suffix = endOfDay ? "T23:59:59.999Z" : "T00:00:00.000Z";
    const timestamp = Date.parse(`${trimmed}${suffix}`);
    if (!Number.isNaN(timestamp)) return timestamp;
  }

  throw CustomError.badRequest(
    `'${field}' debe ser epoch millis o fecha YYYY-MM-DD`,
  );
};
