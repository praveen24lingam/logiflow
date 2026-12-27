import type { InputHTMLAttributes } from 'react';

export interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export function TextInput({
  hasError = false,
  className = '',
  id,
  ...props
}: TextInputProps) {
  const borderClass = hasError ? 'border-2 border-danger' : 'border border-control hover:border-muted';
  const describedBy = hasError && id ? `${id}-error` : props['aria-describedby'];

  return (
    <input
      id={id}
      aria-invalid={hasError || undefined}
      aria-describedby={describedBy}
      className={`w-full min-h-(--size-tap) px-3.5 py-2 bg-paper text-ink text-sm md:text-base rounded-control transition-colors placeholder:text-muted ${borderClass} disabled:bg-ground disabled:text-muted ${className}`.trim()}
      {...props}
    />
  );
}
