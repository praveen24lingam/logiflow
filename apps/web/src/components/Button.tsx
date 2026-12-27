import type { ButtonHTMLAttributes } from 'react';

export type ButtonVariant = 'main' | 'plain' | 'danger' | 'quiet';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  working?: boolean;
  workingLabel?: string;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  main: 'bg-signal border border-signal text-paper hover:bg-signal-press hover:border-signal-press transition-colors',
  plain: 'bg-paper border border-control text-ink hover:bg-ground transition-colors',
  danger: 'bg-paper border border-danger text-danger hover:bg-danger-tint transition-colors',
  quiet: 'bg-transparent border-0 text-signal font-medium underline decoration-1 underline-offset-4 hover:decoration-2 px-0',
};

export function Button({
  variant = 'plain',
  working = false,
  workingLabel,
  disabled,
  className = '',
  children,
  type = 'button',
  ...props
}: ButtonProps) {
  const isDisabled = disabled || working;
  const base =
    variant === 'quiet'
      ? 'inline-flex items-center justify-center min-h-(--size-tap) font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed'
      : 'inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={working || undefined}
      className={`${base} ${VARIANT_CLASSES[variant]} ${className}`.trim()}
      {...props}
    >
      {working && workingLabel ? workingLabel : children}
    </button>
  );
}
