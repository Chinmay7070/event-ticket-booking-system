import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { anEvent } from '../../test/fixtures';
import { EventCard } from './EventCard';
import type { TicketEvent } from './types';

const now = new Date('2099-01-01T00:00:00.000Z');

function renderCard(overrides: Partial<TicketEvent> = {}) {
  const event = anEvent(overrides);
  const onBook = vi.fn();
  render(<EventCard event={event} now={now} onBook={onBook} />);
  return { event, onBook, user: userEvent.setup() };
}

const bookButton = () => screen.getByRole('button', { name: /^Book/ });

describe('EventCard', () => {
  it('shows what someone needs to choose an event', () => {
    renderCard();

    const card = screen.getByRole('article', { name: 'Rock Night' });
    expect(card).toHaveTextContent('ROCK-2027');
    expect(card).toHaveTextContent('Concert');
    expect(card).toHaveTextContent('City Arena');
    expect(card).toHaveTextContent('1 Mar');
    expect(card).toHaveTextContent('2099');
    // The time zone is shown, so nobody has to guess whose 7:30 it is.
    expect(card).toHaveTextContent(/7:30\s?pm IST/i);
    expect(card).toHaveTextContent('₹1,500');
    expect(card).toHaveTextContent('200 seats left');
  });

  it('books the event when the button is pressed', async () => {
    const { event, onBook, user } = renderCard();

    await user.click(bookButton());

    expect(onBook).toHaveBeenCalledWith(event);
    expect(screen.queryByText('Few left')).not.toBeInTheDocument();
    expect(screen.queryByText('Sold out')).not.toBeInTheDocument();
  });

  it.each([20, 1])('warns when only %i seats are left', (seatsAvailable) => {
    renderCard({ seatsAvailable });

    expect(screen.getByText('Few left')).toBeInTheDocument();
    expect(bookButton()).toBeEnabled();
  });

  it('counts a single seat in the singular', () => {
    renderCard({ seatsAvailable: 1 });

    expect(screen.getByText('1 seat left')).toBeInTheDocument();
  });

  it('disables booking and says why when sold out', () => {
    renderCard({ seatsAvailable: 0 });

    expect(bookButton()).toBeDisabled();
    expect(bookButton()).toHaveAccessibleDescription('Sold out');
  });

  it('disables booking and says why when the event has started', () => {
    renderCard({ startsAt: now.toISOString() });

    expect(bookButton()).toBeDisabled();
    expect(bookButton()).toHaveAccessibleDescription('This event has already started');
  });
});
