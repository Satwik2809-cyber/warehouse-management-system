import axios, { AxiosError, InternalAxiosRequestConfig } from "axios";

const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim().replace(/\/+$/, "");
if (import.meta.env.PROD && !configuredApiBaseUrl) {
  throw new Error("VITE_API_BASE_URL is required for production builds.");
}
const API_BASE_URL = configuredApiBaseUrl || "http://127.0.0.1:8000/api";
const ACCESS_SESSION_KEY = "wms_access_token_ephemeral";

let accessTokenMemory: string | null = sessionStorage.getItem(ACCESS_SESSION_KEY);
let onUnauthorizedCallback: (() => void) | null = null;
let refreshPromise: Promise<string | null> | null = null;

export function setAccessToken(token: string | null) {
  accessTokenMemory = token;
  if (token) {
    sessionStorage.setItem(ACCESS_SESSION_KEY, token);
  } else {
    sessionStorage.removeItem(ACCESS_SESSION_KEY);
  }
}

export function getAccessToken(): string | null {
  return accessTokenMemory;
}

export function setOnUnauthorized(cb: () => void) {
  onUnauthorizedCallback = cb;
}

export const api = axios.create({
  baseURL: API_BASE_URL,
  withCredentials: true,
  headers: {
    "Content-Type": "application/json",
  },
});

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (accessTokenMemory) {
    config.headers.Authorization = `Bearer ${accessTokenMemory}`;
  }
  return config;
});

async function refreshAccessToken(): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post<{ access: string }>(
        `${API_BASE_URL}/auth/refresh/`,
        {},
        { withCredentials: true }
      )
      .then((res) => {
        const newAccess = res.data.access;
        setAccessToken(newAccess);
        return newAccess;
      })
      .catch(() => {
        setAccessToken(null);
        return null;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

api.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as (InternalAxiosRequestConfig & { _retry?: boolean }) | undefined;
    const status = error.response?.status;
    const url = originalRequest?.url || "";

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !url.includes("/auth/login/") &&
      !url.includes("/auth/refresh/")
    ) {
      originalRequest._retry = true;
      const newAccess = await refreshAccessToken();
      if (newAccess) {
        originalRequest.headers.Authorization = `Bearer ${newAccess}`;
        return api(originalRequest);
      }
      onUnauthorizedCallback?.();
    }

    return Promise.reject(error);
  }
);

export function extractApiError(error: unknown, fallback = "An unexpected error occurred."): string {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error.message : fallback;
  }
  const data = error.response?.data as Record<string, unknown> | undefined;
  if (!data) {
    if (error.code === "ERR_NETWORK") {
      return "Unable to reach the warehouse API server. Please check connectivity.";
    }
    return error.message || fallback;
  }
  if (typeof data.detail === "string") {
    return data.detail;
  }
  if (typeof data.message === "string") {
    return data.message;
  }
  for (const value of Object.values(data)) {
    if (Array.isArray(value) && value.length > 0 && typeof value[0] === "string") {
      return value[0];
    }
    if (typeof value === "string") {
      return value;
    }
  }
  return fallback;
}
