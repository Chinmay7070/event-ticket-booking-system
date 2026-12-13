import type { Query } from '../../lib/api-client';
import { toDateRange } from '../../lib/date-range';
import { rupeesToPaise } from '../../lib/money';
import { CATEGORIES } from './types';

/**
 * The filters as the URL and the form hold them: prices in rupees and dates as
 * the days the user picked. They are converted only when a request is made.
 */
export const FILTER_KEYS = [
  'name',
  'venue',
  'category',
  'from',
  'to',
  'minPrice',
  'maxPrice',
] as const;

export type FilterKey = (typeof FILTER_KEYS)[number];

export const PAGE_SIZE = 12;
const MAX_PAGE = 1_000_000;

export function readPage(params: URLSearchParams): number {
  const page = Number(params.get('page') ?? 1);
  return Number.isInteger(page) && page >= 1 && page <= MAX_PAGE ? page : 1;
}

/** The request for what the URL asks: the list, or a search when anything is filtered. */
export function toEventRequest(params: URLSearchParams): { path: string; query: Query } {
  const text = (key: FilterKey) => params.get(key)?.trim() || undefined;
  const price = (key: FilterKey) => rupeesToPaise(params.get(key) ?? '');
  const category = text('category')?.toUpperCase();

  const filters: Query = {
    name: text('name'),
    venue: text('venue'),
    category: CATEGORIES.find((known) => known === category),
    ...toDateRange(text('from'), text('to')),
    minPricePaise: price('minPrice'),
    maxPricePaise: price('maxPrice'),
  };
  const used = Object.fromEntries(
    Object.entries(filters).filter(([, value]) => value !== undefined),
  );

  return {
    path: Object.keys(used).length > 0 ? '/api/events/search' : '/api/events',
    query: { ...used, page: readPage(params), pageSize: PAGE_SIZE },
  };
}
