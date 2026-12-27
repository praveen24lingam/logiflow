import type { ReactNode, SelectHTMLAttributes } from 'react';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
  children: ReactNode;
}

export function Select({
  hasError = false,
  className = '',
  id,
  children,
  ...props
}: SelectProps) {
  const borderClass = hasError ? 'border-2 border-danger' : 'border border-control hover:border-muted';
  const describedBy = hasError && id ? `${id}-error` : props['aria-describedby'];

  return (
    <div className="relative">
      <select
        id={id}
        aria-invalid={hasError || undefined}
        aria-describedby={describedBy}
        className={`w-full appearance-none min-h-(--size-tap) pl-3.5 pr-10 py-2 bg-paper text-ink text-sm md:text-base rounded-control transition-colors ${borderClass} disabled:bg-ground disabled:text-muted ${className}`.trim()}
        {...props}
      >
        {children}
      </select>
      <svg
        viewBox="0 0 24 24"
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-ink"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
      >
        <path d="M6 9l6 6 6-6" />
      </svg>
    </div>
  );
}
