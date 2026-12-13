import { z } from 'zod';

/** Paging rules shared by every list endpoint: page and pageSize in, a pagination block out. */

const MAX_PAGE_SIZE = 100;
/** Far beyond any real listing; keeps the database offset a sensible integer. */
const MAX_PAGE = 1_000_000;

/** A whole number that arrives as text in the query string. */
export const queryNumber = (label: string, min: number, max: number) =>
  z.coerce
    .number(`${label} must be a number`)
    .int(`${label} must be a whole number`)
    .min(min, `${label} must be at least ${min}`)
    .max(max, `${label} cannot be more than ${max}`);

/** A search form sends "name=" for an empty field. That means "not given". */
export function withoutBlanks(query: unknown): unknown {
  if (typeof query !== 'object' || query === null) {
    return query;
  }
  return Object.fromEntries(
    Object.entries(query).filter(([, value]) => !(typeof value === 'string' && !value.trim())),
  );
}

export const paginationFields = {
  page: queryNumber('Page', 1, MAX_PAGE).default(1),
  pageSize: queryNumber('Page size', 1, MAX_PAGE_SIZE).default(20),
};

/** Query of a list endpoint that only pages. */
export const paginationQuerySchema = z.preprocess(withoutBlanks, z.object(paginationFields));

export type PaginationQuery = z.infer<typeof paginationQuerySchema>;

/** Which rows of the database to read for one page. */
export interface PageRequest {
  skip: number;
  take: number;
}

/** The pagination block of a list response. */
export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export const toPageRequest = ({ page, pageSize }: PaginationQuery): PageRequest => ({
  skip: (page - 1) * pageSize,
  take: pageSize,
});

export const toPagination = ({ page, pageSize }: PaginationQuery, total: number): Pagination => ({
  page,
  pageSize,
  total,
  totalPages: Math.ceil(total / pageSize),
});
