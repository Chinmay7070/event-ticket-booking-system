import type { Category } from './types';

/** Each category has its own hue: a badge fill and a stripe on the ticket. */
export const CATEGORY_STYLES: Record<Category, { label: string; badge: string; stripe: string }> = {
  CONCERT: { label: 'Concert', badge: 'bg-violet-100 text-violet-800', stripe: 'bg-violet-500' },
  CONFERENCE: { label: 'Conference', badge: 'bg-sky-100 text-sky-800', stripe: 'bg-sky-500' },
  SPORTS: { label: 'Sports', badge: 'bg-emerald-100 text-emerald-800', stripe: 'bg-emerald-500' },
  THEATRE: { label: 'Theatre', badge: 'bg-amber-100 text-amber-900', stripe: 'bg-amber-500' },
};
