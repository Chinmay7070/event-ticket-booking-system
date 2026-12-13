import type { TicketEvent } from '../events/types';

/** A booking as the API returns it (docs/api.md). */
export interface Booking {
  id: string;
  tickets: number;
  unitPricePaise: number;
  totalPricePaise: number;
  status: 'CONFIRMED' | 'CANCELLED';
  bookedAt: string;
  cancelledAt: string | null;
  event: Pick<TicketEvent, 'id' | 'code' | 'name' | 'venue' | 'category' | 'startsAt'>;
  /** Decided by the server: confirmed and the event has not started. */
  canCancel: boolean;
}
