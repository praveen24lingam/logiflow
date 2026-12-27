import { useEffect, useRef, type ReactNode } from 'react';

export interface DialogProps {
  open: boolean;
  titleId: string;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function Dialog({ open, titleId, title, onClose, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="bg-paper text-ink border-2 border-ink rounded-none shadow-panel p-6 max-w-md w-full backdrop:bg-ink/40"
    >
      <h2 id={titleId} className="font-label text-2xl font-semibold mb-3">
        {title}
      </h2>
      {children}
    </dialog>
  );
}
