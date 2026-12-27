import { Button } from './Button';
import { Notice } from './Notice';

export interface WakingScreenProps {
  seconds: number;
  failed?: boolean;
  onRetry?: () => void;
}

export function WakingScreen({ seconds, failed = false, onRetry }: WakingScreenProps) {
  if (failed) {
    return (
      <Notice tone="danger">
        <p className="font-semibold">The server did not answer in time.</p>
        <p className="mt-2">Try again in a moment.</p>
        {onRetry && (
          <Button variant="plain" className="mt-4" onClick={onRetry}>
            Try again
          </Button>
        )}
      </Notice>
    );
  }

  return (
    <Notice tone="info">
      <p className="font-semibold">The server is waking up.</p>
      <p className="mt-2">
        It runs on a free plan and sleeps when nobody uses it. This can take about a minute.
      </p>
      <p className="mt-2 tabular-nums">Waiting for {seconds} seconds.</p>
    </Notice>
  );
}
