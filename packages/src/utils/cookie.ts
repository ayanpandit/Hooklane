const isProduction = process.env.NODE_ENV === "production";

export const COOKIE_NAME = "session_token";

export const COOKIE_OPTIONS = {
  path: "/",
  httpOnly: true,
  sameSite: (isProduction ? "strict" : "lax") as "strict" | "lax",
  secure: isProduction,
};
