import { useEffect, useRef, type ReactNode } from 'react';

export interface SidePanelProps {
  open: boolean;
  title: string;
  onClose: () => void;
  inlineOnDesktop?: boolean;
  children: ReactNode;
}

export function SidePanel({
  open,
  title,
  onClose,
  inlineOnDesktop = false,
  children,
}: SidePanelProps) {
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

  const wrapperClass = inlineOnDesktop
    ? 'fixed inset-0 z-40 flex justify-end bg-ink/40 lg:static lg:inset-auto lg:z-auto lg:block lg:bg-transparent'
    : 'fixed inset-0 lg:top-16 z-40 flex justify-end bg-ink/40 lg:bg-transparent lg:pointer-events-none';

  const panelClass = inlineOnDesktop
    ? 'panel-slide-in w-full h-full bg-paper border-l border-rule shadow-panel flex flex-col overflow-y-auto lg:w-full lg:h-auto lg:border lg:border-rule lg:rounded-card lg:shadow-card lg:sticky lg:top-20 lg:overflow-hidden'
    : 'panel-slide-in pointer-events-auto w-full lg:w-(--size-panel) h-full bg-paper border-l border-rule shadow-panel flex flex-col overflow-y-auto';

  return (
    <div role="dialog" aria-modal={inlineOnDesktop ? undefined : 'true'} aria-label={title} className={wrapperClass}>
      <div className={panelClass}>
        <div
          className={`flex items-center justify-between gap-4 px-5 py-4 border-b border-rule bg-paper z-10 ${
            inlineOnDesktop ? 'sticky top-0 lg:static' : 'sticky top-0'
          }`}
        >
          <h2 className="text-lg font-semibold text-ink">{title}</h2>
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
