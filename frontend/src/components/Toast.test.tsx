import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useToast } from './toast-context';
import { ToastProvider } from './ToastProvider';

function Saver({ message }: { message: string }) {
  const showToast = useToast();
  return <button onClick={() => showToast(message)}>{message}</button>;
}

const region = () => screen.getByRole('region', { name: 'Notifications' });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('toasts', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const renderSavers = () =>
    render(
      <ToastProvider>
        <Saver message="Booked" />
        <Saver message="Saved" />
      </ToastProvider>,
    );

  it('announces messages politely, one under the other', () => {
    renderSavers();
    // The live region exists before the first message, or it is not announced.
    expect(region()).toHaveAttribute('aria-live', 'polite');

    press('Booked');
    press('Saved');

    expect(within(region()).getByText('Booked')).toBeInTheDocument();
    expect(within(region()).getByText('Saved')).toBeInTheDocument();
  });

  it('removes a message after five seconds', () => {
    renderSavers();
    press('Booked');

    act(() => vi.advanceTimersByTime(4_999));
    expect(within(region()).getByText('Booked')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1));

    expect(within(region()).queryByText('Booked')).not.toBeInTheDocument();
  });

  it('can be dismissed sooner', () => {
    renderSavers();
    press('Booked');

    press('Dismiss');

    expect(within(region()).queryByText('Booked')).not.toBeInTheDocument();
  });
});
