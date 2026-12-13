export const CATEGORIES = ['CONCERT', 'CONFERENCE', 'SPORTS', 'THEATRE'] as const;

export type Category = (typeof CATEGORIES)[number];

/** An event as the API returns it (docs/api.md). Named to avoid the DOM's Event. */
export interface TicketEvent {
  id: string;
  code: string;
  name: string;
  venue: string;
  category: Category;
  startsAt: string;
  ticketPricePaise: number;
  seatsAvailable: number;
  createdAt: string;
  updatedAt: string;
}

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface EventPage {
  events: TicketEvent[];
  pagination: Pagination;
}
