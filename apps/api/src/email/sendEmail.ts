import type { DeliveryMode } from '../models/Notification.js';

export interface EmailConfig {
  resendApiKey?: string;
  emailFrom: string;
  realEmailTo?: string;
}

export interface SendEmailInput {
  notificationId: string;
  toEmail: string;
  subject: string;
  body: string;
}

export class EmailDeliveryError extends Error {
  readonly unrecoverable: boolean;

  constructor(message: string, unrecoverable: boolean) {
    super(message);
    this.name = 'EmailDeliveryError';
    this.unrecoverable = unrecoverable;
  }
}

const UNRECOVERABLE_STATUSES = new Set([400, 401, 403, 422]);

export async function sendEmail(
  input: SendEmailInput,
  config: EmailConfig,
): Promise<{ mode: DeliveryMode }> {
  const realRecipient = config.realEmailTo?.trim().toLowerCase();
  const isReal =
    Boolean(config.resendApiKey) &&
    Boolean(realRecipient) &&
    input.toEmail.trim().toLowerCase() === realRecipient;

  if (!isReal) {
    return { mode: 'DEMO' };
  }

  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': `notification-${input.notificationId}`,
    },
    body: JSON.stringify({
      from: config.emailFrom,
      to: [input.toEmail],
      subject: input.subject,
      text: input.body,
    }),
    signal: AbortSignal.timeout(10_000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    const message = `Resend HTTP ${response.status}${errText ? `: ${errText.slice(0, 180)}` : ''}`;
    throw new EmailDeliveryError(message, UNRECOVERABLE_STATUSES.has(response.status));
  }

  return { mode: 'REAL' };
}
