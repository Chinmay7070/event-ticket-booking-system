import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])';

interface ModalProps {
  /** Id of the heading that names the dialog. */
  labelledBy: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * A modal dialog: focus starts on the element marked data-autofocus, Tab stays
 * inside, Escape closes, and focus goes back to where it was.
 */
export function Modal({ labelledBy, onClose, children }: ModalProps) {
  const panel = useRef<HTMLDivElement>(null);
  const latestClose = useRef(onClose);

  useEffect(() => {
    latestClose.current = onClose;
  });

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panel.current?.querySelector<HTMLElement>('[data-autofocus]')?.focus();

    // On the document, because focus falls to the body when a button that had
    // it becomes disabled.
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        latestClose.current();
        return;
      }
      if (event.key !== 'Tab' || !panel.current) {
        return;
      }
      const items = [...panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const [first, last] = [items[0], items.at(-1)];
      const active = document.activeElement;
      const lost = !items.includes(active as HTMLElement);
      if (event.shiftKey && (active === first || lost)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && (active === last || lost)) {
        event.preventDefault();
        first?.focus();
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  return createPortal(
    <div
      className="bg-ink/60 fixed inset-0 z-40 flex flex-col items-center overflow-y-auto sm:p-4"
      // A press that starts on the backdrop itself, not one dragged out of the panel.
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        className="bg-paper mt-auto w-full max-w-md shrink-0 rounded-t-3xl p-6 shadow-xl sm:my-auto sm:rounded-3xl"
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
