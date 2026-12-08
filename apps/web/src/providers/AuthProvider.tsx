'use client';

import * as React from 'react';
import {
  ApiError,
  AuthSessionData,
  rawApiRequest,
  rawBlobRequest,
} from '@/lib/api-client';

export interface LoginPayload {
  tenantSlug: string;
  email: string;
  password: string;
}

export interface SignupPayload {
  tenantSlug: string;
  branchCode?: string;
  fullName: string;
  email: string;
  phone?: string;
  password: string;
}

export interface BootstrapPayload {
  tenantName: string;
  tenantSlug: string;
  primaryBranchName: string;
  primaryBranchCode: string;
  primaryBranchCity?: string;
  adminFullName: string;
  adminEmail: string;
  adminPassword: string;
}

interface AuthContextValue {
  session: AuthSessionData | null;
  ready: boolean;
  login: (payload: LoginPayload) => Promise<AuthSessionData>;
  signup: (payload: SignupPayload) => Promise<AuthSessionData>;
  bootstrapInstitute: (payload: BootstrapPayload) => Promise<AuthSessionData>;
  logout: () => Promise<void>;
  apiFetch: <T>(path: string, options?: RequestInit) => Promise<T>;
  apiDownload: (path: string, filename: string) => Promise<void>;
}

const AuthContext = React.createContext<AuthContextValue | null>(null);
const SESSION_STORAGE_KEY = 'viora-erp-auth-session';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<AuthSessionData | null>(null);
  const [ready, setReady] = React.useState(false);
  const refreshPromiseRef = React.useRef<Promise<string | null> | null>(null);

  const persistSession = React.useCallback((next: AuthSessionData | null) => {
    setSession(next);
    if (next) {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(next));
    } else {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    }
  }, []);

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        setSession(JSON.parse(saved) as AuthSessionData);
      }
    } catch {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } finally {
      setReady(true);
    }
  }, []);

  const login = React.useCallback(
    async (payload: LoginPayload) => {
      const res = await rawApiRequest<AuthSessionData>('/auth/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      persistSession(res);
      return res;
    },
    [persistSession],
  );

  const signup = React.useCallback(
    async (payload: SignupPayload) => {
      const res = await rawApiRequest<AuthSessionData>('/auth/signup', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      persistSession(res);
      return res;
    },
    [persistSession],
  );

  const bootstrapInstitute = React.useCallback(
    async (payload: BootstrapPayload) => {
      const res = await rawApiRequest<AuthSessionData>('/auth/bootstrap', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      persistSession(res);
      return res;
    },
    [persistSession],
  );

  const refreshAccessToken = React.useCallback(async (): Promise<
    string | null
  > => {
    if (!session?.refreshToken) {
      return null;
    }
    if (!refreshPromiseRef.current) {
      refreshPromiseRef.current = (async () => {
        try {
          const refreshed = await rawApiRequest<{
            accessToken: string;
            refreshToken: string;
          }>('/auth/refresh', {
            method: 'POST',
            body: JSON.stringify({ refreshToken: session.refreshToken }),
          });
          const updated: AuthSessionData = {
            ...session,
            accessToken: refreshed.accessToken,
            refreshToken: refreshed.refreshToken,
          };
          persistSession(updated);
          return refreshed.accessToken;
        } catch {
          persistSession(null);
          return null;
        } finally {
          refreshPromiseRef.current = null;
        }
      })();
    }
    return refreshPromiseRef.current;
  }, [session, persistSession]);

  const logout = React.useCallback(async () => {
    if (session?.accessToken && session?.refreshToken) {
      try {
        await rawApiRequest('/auth/logout', {
          method: 'POST',
          token: session.accessToken,
          body: JSON.stringify({ refreshToken: session.refreshToken }),
        });
      } catch {
        // Clear local session regardless of remote logout response
      }
    }
    persistSession(null);
  }, [session, persistSession]);

  const apiFetch = React.useCallback(
    async <T,>(path: string, options: RequestInit = {}): Promise<T> => {
      if (!session?.accessToken) {
        throw new ApiError('Authentication required', 401);
      }
      try {
        return await rawApiRequest<T>(path, {
          ...options,
          token: session.accessToken,
        });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          const newToken = await refreshAccessToken();
          if (newToken) {
            return rawApiRequest<T>(path, {
              ...options,
              token: newToken,
            });
          }
        }
        throw err;
      }
    },
    [session, refreshAccessToken],
  );

  const apiDownload = React.useCallback(
    async (path: string, filename: string): Promise<void> => {
      if (!session?.accessToken) {
        throw new ApiError('Authentication required', 401);
      }
      let blob: Blob;
      try {
        blob = await rawBlobRequest(path, session.accessToken);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          const newToken = await refreshAccessToken();
          if (newToken) {
            blob = await rawBlobRequest(path, newToken);
          } else {
            throw err;
          }
        } else {
          throw err;
        }
      }

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    },
    [session, refreshAccessToken],
  );

  return (
    <AuthContext.Provider
      value={{
        session,
        ready,
        login,
        signup,
        bootstrapInstitute,
        logout,
        apiFetch,
        apiDownload,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = React.useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
