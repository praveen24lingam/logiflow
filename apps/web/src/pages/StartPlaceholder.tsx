import { useEffect } from 'react';
import { Navigate } from 'react-router';
import { homePathForRole, useAuth } from '../auth/AuthProvider';
import { Skeleton } from '../components/Skeleton';

export function StartPlaceholder({ title }: { title: string }) {
  useEffect(() => {
    document.title = `${title} | LogiFlow`;
  }, [title]);

  return (
    <div>
      <h1 className="font-label text-2xl font-semibold text-ink">{title}</h1>
    </div>
  );
}

export function HomeRedirect() {
  const { user, loading } = useAuth();

  if (loading) {
    return <Skeleton className="h-12 w-64" />;
  }

  if (user) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }

  return <Navigate to="/login" replace />;
}
