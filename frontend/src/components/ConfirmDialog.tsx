import { useId } from 'react';
import { Modal } from './Modal';

interface ConfirmDialogProps {
  title: string;
  message: string;
  confirmLabel: string;
  dismissLabel: string;
  pending: boolean;
  error?: string | undefined;
  onConfirm: () => void;
  onClose: () => void;
}

/** "Are you sure?" for actions that cannot be taken back. Focus starts on the safe choice. */
export function ConfirmDialog(props: ConfirmDialogProps) {
  const titleId = useId();
  return (
    <Modal labelledBy={titleId} onClose={props.onClose}>
      <h2 id={titleId} className="text-2xl font-extrabold">
        {props.title}
      </h2>
      <p className="mt-2 wrap-anywhere">{props.message}</p>
      {props.error && (
        <p role="alert" className="bg-coral/10 text-coral-dark mt-4 rounded-xl p-3 font-medium">
          {props.error}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-3">
        <button type="button" className="btn-secondary" data-autofocus onClick={props.onClose}>
          {props.dismissLabel}
        </button>
        <button
          type="button"
          className="btn-primary"
          disabled={props.pending}
          onClick={props.onConfirm}
        >
          {props.confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
