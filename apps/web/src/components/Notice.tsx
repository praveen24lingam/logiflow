import type { ReactNode } from 'react';

export type NoticeTone = 'info' | 'danger' | 'success';

export interface NoticeProps {
  tone?: NoticeTone;
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<NoticeTone, string> = {
  info: 'border-ink',
  danger: 'border-danger',
  success: 'border-delivered',
};

export function Notice({ tone = 'info', children, className = '' }: NoticeProps) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`bg-paper border-l-4 ${TONE_CLASSES[tone]} p-4 max-w-prose ${className}`.trim()}
    >
      {children}
    </div>
  );
}
