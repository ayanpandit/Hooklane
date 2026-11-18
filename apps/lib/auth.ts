const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

export interface User {
  id: string;
  email: string;
  name: string;
  isEmailVerified: boolean;
}

export function getStoredUser(): User | null {
  if (typeof window === "undefined") return null;
  const userJson = localStorage.getItem("hooklane_user");
  if (!userJson) return null;
  try {
    return JSON.parse(userJson);
  } catch {
    return null;
  }
}

export function setStoredUser(user: User | null, token?: string) {
  if (typeof window === "undefined") return;
  if (user) {
    localStorage.setItem("hooklane_user", JSON.stringify(user));
    if (token) {
      localStorage.setItem("hooklane_token", token);
    }
  } else {
    localStorage.removeItem("hooklane_user");
    localStorage.removeItem("hooklane_token");
  }
}

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("hooklane_token");
}

export async function logout(): Promise<void> {
  try {
    await apiRequest("/api/auth/logout", { method: "POST" });
  } catch {
    // Fail-safe
  }
  setStoredUser(null);
  if (typeof document !== "undefined") {
    document.cookie = "session_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
  }
}

export async function revokeAllSessions(): Promise<void> {
  try {
    await apiRequest("/api/auth/revoke-all-sessions", { method: "POST" });
  } catch {
    // Fail-safe
  }
  setStoredUser(null);
  if (typeof document !== "undefined") {
    document.cookie = "session_token=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
  }
}

export async function apiRequest<T = any>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; error?: string; message?: string }> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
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
    });

    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      return {
        success: false,
        error: data.error || data.message || "An error occurred. Please try again.",
      };
    }

    return data;
  } catch {
    return {
      success: false,
      error: "Unable to connect to backend server. Make sure it is running on " + API_BASE,
    };
  }
}
