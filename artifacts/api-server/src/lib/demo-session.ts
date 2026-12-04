import { createHash, randomBytes } from "node:crypto";
import type { CookieOptions } from "express";

export const DEMO_SESSION_COOKIE = "wsa_demo_session";
export const DEMO_SESSION_DAYS = 30;
export const DEMO_SESSION_MAX_AGE = DEMO_SESSION_DAYS * 24 * 60 * 60 * 1000;

export function createDemoSessionToken() {
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");

  return { token, tokenHash };
}

export function hashDemoSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function demoSessionCookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/demo",
    maxAge: DEMO_SESSION_MAX_AGE,
  };
}
