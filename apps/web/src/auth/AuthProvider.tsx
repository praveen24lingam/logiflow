import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import {
  apiFetch,
  setAccessToken,
  subscribeSessionEnded,
  subscribeWaking,
  type WakingState,
} from '../api/client';
import type { AuthResponse, PublicUser, UserRole } from '../api/types';

export function homePathForRole(role: UserRole): string {
  switch (role) {
    case 'CUSTOMER':
      return '/shipments';
    case 'ADMIN':
      return '/admin/shipments';
    case 'DRIVER':
      return '/driver';
  }
}

export interface AuthContextValue {
  user: PublicUser | null;
  loading: boolean;
  sessionMessage: string | null;
  waking: WakingState;
  clearSessionMessage: () => void;
  setSession: (data: AuthResponse) => void;
  signOut: () => Promise<void>;
  refresh: () => Promise<PublicUser | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<PublicUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionMessage, setSessionMessage] = useState<string | null>(null);
  const [waking, setWaking] = useState<WakingState>({
    active: false,
    seconds: 0,
    failed: false,
  });

  const setSession = useCallback((data: AuthResponse) => {
    setAccessToken(data.accessToken);
    setUser(data.user);
    setSessionMessage(null);
  }, []);

  const refresh = useCallback(async (): Promise<PublicUser | null> => {
    try {
      const data = await apiFetch<AuthResponse>('/api/auth/refresh', {
        method: 'POST',
        skipAuth: true,
        retryOnWake: true,
      });
      setAccessToken(data.accessToken);
      setUser(data.user);
      return data.user;
    } catch {
      setAccessToken(null);
      setUser(null);
      return null;
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await apiFetch<void>('/api/auth/logout', {
        method: 'POST',
        skipAuth: true,
      });
    } finally {
      setAccessToken(null);
      setUser(null);
      setSessionMessage(null);
      try {
        sessionStorage.removeItem('logiflow:booking-draft');
        sessionStorage.removeItem('logiflow:booking-idempotency-key');
      } catch {
        // Ignore storage errors during sign out.
      }
    }
  }, []);

  useEffect(() => {
    let active = true;
    const bootstrap = async () => {
      try {
        const data = await apiFetch<AuthResponse>('/api/auth/refresh', {
          method: 'POST',
          skipAuth: true,
          retryOnWake: true,
        });
        if (!active) return;
        setAccessToken(data.accessToken);
        setUser(data.user);
      } catch {
        if (!active) return;
        setAccessToken(null);
        setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };
    void bootstrap();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const unsubWaking = subscribeWaking(setWaking);
    const unsubEnded = subscribeSessionEnded(() => {
      setAccessToken(null);
      setUser(null);
      setSessionMessage('Your session ended. Sign in again.');
    });
    return () => {
      unsubWaking();
      unsubEnded();
    };
  }, []);

  const clearSessionMessage = useCallback(() => setSessionMessage(null), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        sessionMessage,
        waking,
        clearSessionMessage,
        setSession,
        signOut,
        refresh,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
