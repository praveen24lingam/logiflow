import { useEffect, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAuth } from '../auth/AuthProvider';
import { AppHeader } from '../components/AppHeader';
import { DemoNote } from '../components/DemoNote';
import { WakingScreen } from '../components/WakingScreen';

export function AppLayout({ children }: { children: ReactNode }) {
  const { user, signOut, waking, refresh } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const heading = document.querySelector<HTMLElement>('main h1');
    if (heading) {
      heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  }, [location.pathname]);

  const handleSignOut = async () => {
    await signOut();
    navigate('/login', { replace: true, state: null });
  };

  return (
    <div className="min-h-screen flex flex-col">
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <AppHeader user={user} onSignOut={handleSignOut} />
      <main
        id="main-content"
        className="w-full max-w-(--size-layout) mx-auto px-4 lg:px-6 pt-4 lg:pt-6 pb-16 flex-1"
      >
        <DemoNote />
        {waking.active ? (
          <WakingScreen
            seconds={waking.seconds}
            failed={waking.failed}
            onRetry={() => {
              void refresh();
            }}
          />
        ) : (
          children
        )}
      </main>
    </div>
  );
}
