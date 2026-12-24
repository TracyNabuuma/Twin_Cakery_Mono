import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Staff } from '@twin-cakery/domain';
import { api, setAuthRefreshHandler, setAuthTokens } from '@twin-cakery/api-client';

const TOKEN_KEY = 'tc.admin.token';
const REFRESH_KEY = 'tc.admin.refresh';

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStorage(key: string, value: string | null): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}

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
    // A refreshed token is saved so the next visit stays signed in.
    setAuthRefreshHandler((tokens) => {
      writeStorage(TOKEN_KEY, tokens.token);
      writeStorage(REFRESH_KEY, tokens.refreshToken ?? null);
    });
    const token = readStorage(TOKEN_KEY);
    if (!token) {
      setAuthTokens(null);
      setLoading(false);
      return;
    }
    setAuthTokens({ token, refreshToken: readStorage(REFRESH_KEY) ?? undefined });
    api.auth
      .staffMe(token)
      .then((member) => {
        if (!alive) return;
        if (member && member.role === 'admin' && member.active) {
          setStaff(member);
        } else {
          setAuthTokens(null);
          writeStorage(TOKEN_KEY, null);
          writeStorage(REFRESH_KEY, null);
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
      setAuthRefreshHandler(null);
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
    setAuthTokens({ token: result.token, refreshToken: result.refreshToken, expiresAt: result.expiresAt });
    writeStorage(TOKEN_KEY, result.token);
    writeStorage(REFRESH_KEY, result.refreshToken ?? null);
    setStaff(result.staff);
  }, []);

  const signOut = useCallback(() => {
    setAuthTokens(null);
    writeStorage(TOKEN_KEY, null);
    writeStorage(REFRESH_KEY, null);
    setStaff(null);
  }, []);

  const value = useMemo<AuthContextValue>(() => ({ staff, loading, signIn, signOut }), [staff, loading, signIn, signOut]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
