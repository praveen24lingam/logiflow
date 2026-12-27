import { useEffect, useRef, type ReactNode } from 'react';

export interface SidePanelProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}

export function SidePanel({ open, title, onClose, children }: SidePanelProps) {
  const closeButtonRef = useRef<HTMLButtonElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;

    previousFocusRef.current = document.activeElement as HTMLElement | null;
    closeButtonRef.current?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      previousFocusRef.current?.focus();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 lg:top-16 z-40 flex justify-end bg-ink/40 lg:bg-transparent lg:pointer-events-none"
    >
      <div className="panel-slide-in pointer-events-auto w-full lg:w-(--size-panel) h-full bg-paper border-l-2 border-ink shadow-panel flex flex-col overflow-y-auto">
        <div className="flex items-center justify-between gap-4 p-4 border-b border-ink sticky top-0 bg-paper z-10">
          <h2 className="font-label text-xl font-semibold text-ink">{title}</h2>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close panel"
            className="min-h-(--size-tap) min-w-(--size-tap) inline-flex items-center justify-center border border-control rounded-control bg-paper text-ink cursor-pointer hover:bg-ground"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" className="w-5 h-5" stroke="currentColor" strokeWidth="2.5">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>
        <div className="p-4 flex flex-col gap-4 flex-1">{children}</div>
      </div>
    </div>
  );
}
