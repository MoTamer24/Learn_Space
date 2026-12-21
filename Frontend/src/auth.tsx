import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { get, getStoredUser, getToken, post, setStoredUser, setToken, type Role, type User } from './api';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<User>;
  register: (input: { email: string; password: string; displayName: string; role: Role; phone?: string }) => Promise<User>;
  logout: () => void;
  refreshUser: () => Promise<User | null>;
  setUser: (user: User | null) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(() => getStoredUser());
  const [loading, setLoading] = useState<boolean>(() => Boolean(getToken()));

  const setUser = useCallback((next: User | null) => {
    setUserState(next);
    setStoredUser(next);
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, [setUser]);

  const refreshUser = useCallback(async (): Promise<User | null> => {
    if (!getToken()) return null;
    try {
      const me = await get<User>('/auth/me');
      setUser(me);
      return me;
    } catch {
      logout();
      return null;
    }
  }, [logout, setUser]);

  useEffect(() => {
    let cancelled = false;
    if (getToken()) {
      refreshUser().finally(() => {
        if (!cancelled) setLoading(false);
      });
    } else {
      setLoading(false);
    }
    return () => {
      cancelled = true;
    };
  }, [refreshUser]);

  const login = useCallback(
    async (email: string, password: string): Promise<User> => {
      const result = await post<{ accessToken: string; user: User }>('/auth/login', { email, password });
      setToken(result.accessToken);
      setUser(result.user);
      return result.user;
    },
    [setUser],
  );

  const register = useCallback(
    async (input: { email: string; password: string; displayName: string; role: Role; phone?: string }): Promise<User> => {
      await post('/auth/register', input);
      // Register returns the user DTO only, so sign in to obtain a token.
      return login(input.email, input.password);
    },
    [login],
  );

  const value = useMemo<AuthContextValue>(
    () => ({ user, loading, login, register, logout, refreshUser, setUser }),
    [user, loading, login, register, logout, refreshUser, setUser],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}

export function homePathFor(user: User | null): string {
  if (!user) return '/login';
  if (user.role === 'Teacher') return user.teacherProfileComplete === false ? '/teacher/setup' : '/teacher';
  return '/student';
}
