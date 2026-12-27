import type { ReactNode } from 'react';

export type NoticeTone = 'info' | 'danger' | 'success';

export interface NoticeProps {
  tone?: NoticeTone;
  children: ReactNode;
  className?: string;
}

const TONE_CLASSES: Record<NoticeTone, string> = {
  info: 'border-l-signal bg-signal-tint text-ink',
  danger: 'border-l-danger bg-danger-tint text-ink',
  success: 'border-l-delivered bg-delivered-tint text-ink',
};

export function Notice({ tone = 'info', children, className = '' }: NoticeProps) {
  return (
    <div
      role={tone === 'danger' ? 'alert' : 'status'}
      className={`border border-rule border-l-4 rounded-control ${TONE_CLASSES[tone]} p-4 text-sm max-w-prose ${className}`.trim()}
    >
      {children}
    </div>
  );
}
