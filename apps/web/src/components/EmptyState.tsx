import type { ReactNode } from 'react';

export interface EmptyStateProps {
  message: string;
  action?: ReactNode;
}

export function EmptyState({ message, action }: EmptyStateProps) {
  return (
    <div className="bg-paper border border-rule rounded-card shadow-card p-8 flex flex-col items-start gap-4">
      <p className="text-base text-ink">{message}</p>
      {action}
    </div>
  );
}
