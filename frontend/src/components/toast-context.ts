import { createContext, useContext } from 'react';

export const ToastContext = createContext<((message: string) => void) | null>(null);

/** Returns a function that shows a short confirmation message. */
export function useToast() {
  const show = useContext(ToastContext);
  if (!show) {
    throw new Error('useToast() needs a ToastProvider above it');
  }
  return show;
}
