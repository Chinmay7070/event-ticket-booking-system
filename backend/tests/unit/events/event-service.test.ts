import { describe, expect, it, vi } from 'vitest';
import {
  DuplicateEventCodeError,
  EventHasBookingsError,
  type EventRecord,
  type EventRepository,
} from '../../../src/modules/events/event.repository.js';
import type { CreateEventInput } from '../../../src/modules/events/event.schemas.js';
import { createEventService } from '../../../src/modules/events/event.service.js';

const NOW = new Date('2027-01-15T12:00:00.000Z');
const fixedClock = { now: () => NOW };

const input: CreateEventInput = {
  code: 'ROCK-2027',
  name: 'Rock Night',
  venue: 'City Arena',
  category: 'CONCERT',
  startsAt: new Date('2027-03-01T14:00:00.000Z'),
  ticketPricePaise: 150_000,
  seatsAvailable: 200,
};

function setup() {
  const events: EventRepository = {
    create: vi.fn(async (event: CreateEventInput): Promise<EventRecord> => ({
      ...event,
      id: 'event-1',
      createdAt: NOW,
      updatedAt: NOW,
    })),
    search: vi.fn(async () => ({ events: [], total: 0 })),
    remove: vi.fn(async () => true),
    update: vi.fn(async (id: string, changes: Partial<CreateEventInput>) => ({
      ...input,
      ...changes,
      id,
      createdAt: NOW,
      updatedAt: NOW,
    })),
  };
  return { events, service: createEventService({ events, clock: fixedClock }) };
}

describe('create', () => {
  it('stores the event and returns it', async () => {
    const { events, service } = setup();

    const created = await service.create(input);

    expect(events.create).toHaveBeenCalledWith(input);
    expect(created).toEqual({ ...input, id: 'event-1', createdAt: NOW, updatedAt: NOW });
  });

  it.each([
    ['in the past', new Date(NOW.getTime() - 1)],
    ['exactly now', NOW],
  ])('rejects a start time %s with a 400 on startsAt', async (_label, startsAt) => {
    const { events, service } = setup();

    await expect(service.create({ ...input, startsAt })).rejects.toMatchObject({
      statusCode: 400,
      code: 'VALIDATION_ERROR',
      details: [{ path: 'startsAt', message: 'Start time must be in the future' }],
    });
    expect(events.create).not.toHaveBeenCalled();
  });

  it('answers 409 EVENT_CODE_TAKEN when the repository reports a duplicate code', async () => {
    const { events, service } = setup();
    vi.mocked(events.create).mockRejectedValueOnce(new DuplicateEventCodeError());

    await expect(service.create(input)).rejects.toMatchObject({
      statusCode: 409,
      code: 'EVENT_CODE_TAKEN',
    });
  });
});

describe('search', () => {
  it('asks only for events after now, one page at a time', async () => {
    const { events, service } = setup();

    await service.search({ page: 3, pageSize: 10, name: 'rock' });

    expect(events.search).toHaveBeenCalledWith(
      { name: 'rock', startsAfter: NOW },
      { skip: 20, take: 10 },
    );
  });

  it('reports the page, the total and the number of pages', async () => {
    const { events, service } = setup();
    vi.mocked(events.search).mockResolvedValueOnce({ events: [], total: 41 });

    const result = await service.search({ page: 1, pageSize: 20 });

    expect(result).toEqual({
      events: [],
      pagination: { page: 1, pageSize: 20, total: 41, totalPages: 3 },
    });
  });
});

describe('update', () => {
  it('applies the changes and returns the updated event', async () => {
    const { events, service } = setup();

    const updated = await service.update('event-1', { ticketPricePaise: 99 });

    expect(events.update).toHaveBeenCalledWith('event-1', { ticketPricePaise: 99 });
    expect(updated.ticketPricePaise).toBe(99);
  });

  it('rejects a new start time that is not in the future', async () => {
    const { events, service } = setup();

    await expect(service.update('event-1', { startsAt: NOW })).rejects.toMatchObject({
      statusCode: 400,
    });
    expect(events.update).not.toHaveBeenCalled();
  });

  it('answers 404 EVENT_NOT_FOUND for an unknown id', async () => {
    const { events, service } = setup();
    vi.mocked(events.update).mockResolvedValueOnce(null);

    await expect(service.update('missing', { name: 'New' })).rejects.toMatchObject({
      statusCode: 404,
      code: 'EVENT_NOT_FOUND',
    });
  });

  it('answers 409 EVENT_CODE_TAKEN when the new code belongs to another event', async () => {
    const { events, service } = setup();
    vi.mocked(events.update).mockRejectedValueOnce(new DuplicateEventCodeError());

    await expect(service.update('event-1', { code: 'TAKEN' })).rejects.toMatchObject({
      statusCode: 409,
      code: 'EVENT_CODE_TAKEN',
    });
  });
});

describe('remove', () => {
  it('deletes the event', async () => {
    const { events, service } = setup();

    await service.remove('event-1');

    expect(events.remove).toHaveBeenCalledWith('event-1');
  });

  it('answers 404 EVENT_NOT_FOUND for an unknown id', async () => {
    const { events, service } = setup();
    vi.mocked(events.remove).mockResolvedValueOnce(false);

    await expect(service.remove('missing')).rejects.toMatchObject({
      statusCode: 404,
      code: 'EVENT_NOT_FOUND',
    });
  });

  it('answers 409 EVENT_HAS_BOOKINGS when bookings still point at the event', async () => {
    const { events, service } = setup();
    vi.mocked(events.remove).mockRejectedValueOnce(new EventHasBookingsError());

    await expect(service.remove('event-1')).rejects.toMatchObject({
      statusCode: 409,
      code: 'EVENT_HAS_BOOKINGS',
    });
  });
});
