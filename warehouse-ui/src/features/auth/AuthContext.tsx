import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, getAccessToken, setAccessToken, setOnUnauthorized } from "@/services/api";
import type { User } from "@/types/wms";

interface LoginPayload {
  identifier: string;
  password: string;
  remember_me?: boolean;
}

interface AuthContextValue {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (payload: LoginPayload) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);
const SESSION_HINT_KEY = "wms_session_hint";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const clearSession = useCallback(() => {
    setAccessToken(null);
    localStorage.removeItem(SESSION_HINT_KEY);
    setUser(null);
  }, []);

  useEffect(() => {
    setOnUnauthorized(clearSession);
  }, [clearSession]);

  const bootstrapSession = useCallback(async () => {
    setIsLoading(true);
    try {
      if (getAccessToken()) {
        const res = await api.get<User>("/auth/me/");
        setUser(res.data);
      } else if (localStorage.getItem(SESSION_HINT_KEY) === "1") {
        // Attempt silent refresh using HttpOnly cookie when a prior session existed
        const refreshRes = await api.post<{ access: string; user: User }>("/auth/refresh/", {});
        setAccessToken(refreshRes.data.access);
        setUser(refreshRes.data.user);
      }
    } catch {
      clearSession();
    } finally {
      setIsLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    bootstrapSession();
  }, [bootstrapSession]);

  const login = useCallback(async (payload: LoginPayload): Promise<User> => {
    const res = await api.post<{ access: string; user: User }>("/auth/login/", payload);
    setAccessToken(res.data.access);
    if (payload.remember_me) {
      localStorage.setItem(SESSION_HINT_KEY, "1");
    }
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.post("/auth/logout/", {});
    } finally {
      clearSession();
    }
  }, [clearSession]);

  const refreshUser = useCallback(async () => {
    const res = await api.get<User>("/auth/me/");
    setUser(res.data);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading,
        isAuthenticated: Boolean(user),
        login,
        logout,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
