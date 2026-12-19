import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Staff } from '@twin-cakery/domain';
import { api } from '@twin-cakery/api-client';

const TOKEN_KEY = 'tc.admin.token';

type AuthContextValue = {
  staff: Staff | null;
  loading: boolean;
  signIn: (phoneOrCode: string) => Promise<void>;
  signOut: () => void;
};

const AuthContext = createContext<AuthContextValue>({
  staff: null,
  loading: true,
  signIn: async () => {},
  signOut: () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [staff, setStaff] = useState<Staff | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    const token = (() => {
      try {
        return window.localStorage.getItem(TOKEN_KEY);
      } catch {
        return null;
      }
    })();
    if (!token) {
      setLoading(false);
      return;
    }
    api.auth
      .staffMe(token)
      .then((member) => {
        if (!alive) return;
        if (member && member.role === 'admin' && member.active) {
          setStaff(member);
        } else {
          try {
            window.localStorage.removeItem(TOKEN_KEY);
          } catch {
            // ignore
          }
        }
      })
      .catch(() => {
        // keep signed out
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const signIn = useCallback(async (phoneOrCode: string) => {
    const result = await api.auth.staffLogin(phoneOrCode);
    if (result.staff.role !== 'admin') {
      throw new Error(
        'The operations center is for administrators. Use the Twin Cakery Ops app for production, sales, care or rider work.',
      );
    }
    if (!result.staff.active) throw new Error('This staff account is inactive.');
    try {
      window.localStorage.setItem(TOKEN_KEY, result.token);
    } catch {
      // ignore
    }
    setStaff(result.staff);
  }, []);

  const signOut = useCallback(() => {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
    } catch {
      // ignore
    }
    setStaff(null);
  }, []);

  const value = useMemo<AuthContextValue>(() => ({ staff, loading, signIn, signOut }), [staff, loading, signIn, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
