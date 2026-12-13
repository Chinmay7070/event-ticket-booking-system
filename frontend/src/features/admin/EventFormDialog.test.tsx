import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { describe, expect, it } from 'vitest';
import { anEvent } from '../../test/fixtures';
import { apiError, serveEvents } from '../../test/mocks';
import { renderWithProviders } from '../../test/render';
import { API, server } from '../../test/server';
import { AdminPage } from './AdminPage';

const rock = anEvent();

/** Opens the create or edit form and records what it sends. */
async function open(button: 'New event' | 'Edit Rock Night', respond?: () => Response) {
  const lists = serveEvents(() => ({ events: [rock] }));
  const sent: unknown[] = [];
  const answer = async ({ request }: { request: Request }) => {
    sent.push(await request.json());
    return respond?.() ?? HttpResponse.json(rock);
  };
  server.use(
    http.post(`${API}/api/events`, answer),
    http.put(`${API}/api/events/${rock.id}`, answer),
  );
  const view = renderWithProviders(<AdminPage />, { route: '/admin' });
  await view.user.click(await screen.findByRole('button', { name: button }));
  return { ...view, sent, lists };
}

const form = () => within(screen.getByRole('dialog'));
const field = (name: string) => form().getByLabelText(name);
const save = () => form().getByRole('button', { name: /^(Create event|Save changes)$/ });
/** datetime-local inputs cannot be typed into reliably in jsdom. */
const set = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });

function fillValid() {
  set('Code', 'jazz-1');
  set('Name', 'Jazz Night');
  set('Venue', 'Blue Room');
  set('Category', 'CONCERT');
  set('Date and time', '2099-05-01T19:30');
  set('Ticket price (₹)', '750.50');
  set('Seats', '80');
}

describe('event form', () => {
  it('creates an event', async () => {
    const { user, sent, lists } = await open('New event');

    fillValid();
    await user.click(save());

    expect(await screen.findByText('Created Jazz Night')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sent).toEqual([
      {
        code: 'JAZZ-1',
        name: 'Jazz Night',
        venue: 'Blue Room',
        category: 'CONCERT',
        startsAt: '2099-05-01T14:00:00.000Z',
        ticketPricePaise: 75_050,
        seatsAvailable: 80,
      },
    ]);
    await waitFor(() => expect(lists.length).toBeGreaterThan(1));
  });

  it('shows what is wrong on each field without calling the API', async () => {
    const { user, sent } = await open('New event');

    await user.click(save());

    await waitFor(() => expect(field('Code')).toBeInvalid());
    for (const name of [
      'Name',
      'Venue',
      'Category',
      'Date and time',
      'Ticket price (₹)',
      'Seats',
    ]) {
      expect(field(name)).toBeInvalid();
    }
    expect(sent).toHaveLength(0);
  });

  it('edits only what was changed, and has no seats field', async () => {
    const { user, sent } = await open('Edit Rock Night');

    expect(field('Name')).toHaveValue('Rock Night');
    expect(field('Date and time')).toHaveValue('2099-03-01T19:30');
    expect(field('Ticket price (₹)')).toHaveValue(1500);
    expect(form().queryByLabelText('Seats')).not.toBeInTheDocument();
    set('Name', 'Rock Morning');
    await user.click(save());

    expect(await screen.findByText('Saved changes to Rock Morning')).toBeInTheDocument();
    expect(sent).toEqual([{ name: 'Rock Morning' }]);
  });

  it('sends nothing when nothing was changed', async () => {
    const { user, sent } = await open('Edit Rock Night');

    await user.click(save());

    expect(await screen.findByText('Nothing to save')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(sent).toHaveLength(0);
  });

  it('puts a taken code under the code field', async () => {
    const { user } = await open('New event', () =>
      apiError(409, 'EVENT_CODE_TAKEN', 'An event with this code already exists'),
    );

    fillValid();
    await user.click(save());

    await waitFor(() =>
      expect(field('Code')).toHaveAccessibleDescription('An event with this code already exists'),
    );
  });

  it('puts server validation details on their fields', async () => {
    const { user } = await open('New event', () =>
      apiError(400, 'VALIDATION_ERROR', 'Request validation failed', [
        { path: 'startsAt', message: 'Start time must be in the future' },
        { path: 'ticketPricePaise', message: 'Ticket price is too high' },
        { path: 'seatsAvailable', message: 'Too many seats' },
      ]),
    );

    fillValid();
    await user.click(save());

    await waitFor(() =>
      expect(field('Date and time')).toHaveAccessibleDescription(
        'Start time must be in the future',
      ),
    );
    expect(field('Ticket price (₹)')).toHaveAccessibleDescription('Ticket price is too high');
    expect(field('Seats')).toHaveAccessibleDescription('Too many seats');
  });

  it('shows a started event as an error for the whole form', async () => {
    const { user } = await open('Edit Rock Night', () =>
      apiError(409, 'EVENT_ALREADY_STARTED', 'This event has already started'),
    );

    set('Name', 'Too Late');
    await user.click(save());

    expect(await form().findByRole('alert')).toHaveTextContent('This event has already started');
  });
});
