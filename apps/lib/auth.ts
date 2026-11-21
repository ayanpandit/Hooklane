// API calls go through the Next.js proxy (/api/* → backend). Never expose backend URL to browser.
const API_BASE = "";

export interface User {
  id: string;
  email: string;
  name: string;
  isEmailVerified: boolean;
}

// --- In-memory token store (not in localStorage — prevents XSS token theft) ---
let _sessionToken: string | null = null;

export function setSessionToken(token: string | null) {
  _sessionToken = token;
}

export function getSessionToken(): string | null {
  return _sessionToken;
}

// --- User profile cache (non-sensitive, stored in localStorage for persistence across page loads) ---
export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  const userJson = localStorage.getItem("hooklane_user");
  if (!userJson) return null;
  try {
    return JSON.parse(userJson) as User;
  } catch {
    return null;
  }
}

export function setStoredUser(user: User | null) {
  if (typeof window === "undefined") return;
  if (user) {
    localStorage.setItem("hooklane_user", JSON.stringify(user));
  } else {
    localStorage.removeItem("hooklane_user");
  }
}

/** @deprecated use setSessionToken(null) + setStoredUser(null) instead */
export function getStoredToken(): string | null {
  return _sessionToken;
}

export async function logout(): Promise<void> {
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });
  } catch {
    // Fail-safe: always clear local state even if network fails
  }
  setSessionToken(null);
  setStoredUser(null);
  if (typeof document !== "undefined") {
    document.cookie =
      "session_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict";
  }
}

export async function revokeAllSessions(): Promise<void> {
  try {
    await apiRequest("/api/auth/revoke-all-sessions", { method: "POST" });
  } catch {
    // Fail-safe
  }
  setSessionToken(null);
  setStoredUser(null);
  if (typeof document !== "undefined") {
    document.cookie =
      "session_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Strict";
  }
}

export async function apiRequest<T = unknown>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; error?: string; message?: string }> {
  const token = getSessionToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-Requested-With": "XMLHttpRequest", // CSRF mitigation hint
    ...(options.headers as Record<string, string>),
  };

  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  try {
    const res = await fetch(`${API_BASE}${endpoint}`, {
      ...options,
      headers,
      credentials: "include",
      signal: AbortSignal.timeout(10_000), // 10 s timeout — prevent hanging
    });

    // Validate Content-Type before parsing to prevent JSON injection
    const contentType = res.headers.get("content-type") ?? "";
    if (!contentType.includes("application/json")) {
      return { success: false, error: "Unexpected response from server." };
    }

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return {
        success: false,
        error: data.error || data.message || "An error occurred. Please try again.",
      };
    }

    return data;
  } catch (err) {
    if (err instanceof DOMException && err.name === "TimeoutError") {
      return { success: false, error: "Request timed out. Please try again." };
    }
    return { success: false, error: "Unable to connect to the server. Please try again." };
  }
}
