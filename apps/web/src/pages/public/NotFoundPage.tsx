import { useEffect } from 'react';
import { Link } from 'react-router';
import { homePathForRole, useAuth } from '../../auth/AuthProvider';

export function NotFoundPage() {
  const { user } = useAuth();
  const target = user ? homePathForRole(user.role) : '/';

  useEffect(() => {
    document.title = 'Page not found | LogiFlow';
  }, []);

  return (
    <div className="bg-paper border border-rule p-6 max-w-md flex flex-col items-start gap-4">
      <h1 className="font-label text-2xl font-semibold text-ink">This page does not exist.</h1>
      <Link
        to={target}
        className="inline-flex items-center justify-center min-h-(--size-tap) px-4 py-2 rounded-control border border-control bg-paper text-ink font-medium no-underline hover:bg-ground"
      >
        Go to start page
      </Link>
    </div>
  );
}
