import { useEffect, useRef } from 'react';
import type { ComponentProps } from 'react';

const DELAY_MS = 300;

interface DebouncedInputProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange'> {
  /** The committed value, for example from the URL. */
  value: string;
  /** Called once typing pauses. */
  onCommit: (value: string) => void;
}

/**
 * The input keeps what is being typed; it is only overwritten when the value
 * changes from outside, such as by the browser's back button.
 */
export function DebouncedInput({ value, onCommit, ...props }: DebouncedInputProps) {
  const input = useRef<HTMLInputElement>(null);
  const sent = useRef(value);
  const timer = useRef<number | undefined>(undefined);
  const latestCommit = useRef(onCommit);

  // A timer must call the newest callback, not the one from when it was started.
  useEffect(() => {
    latestCommit.current = onCommit;
  });

  useEffect(() => {
    if (value !== sent.current && input.current) {
      window.clearTimeout(timer.current);
      sent.current = value;
      input.current.value = value;
    }
  }, [value]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  return (
    <input
      ref={input}
      defaultValue={value}
      onChange={(change) => {
        const next = change.target.value;
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
          sent.current = next;
          latestCommit.current(next);
        }, DELAY_MS);
      }}
      {...props}
    />
  );
}
