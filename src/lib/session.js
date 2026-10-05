import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const SESSION_COOKIE = "__Host-epic-admin";
export const AUTH_COOKIE = "__Host-epic-admin-auth";
export const LOGIN_ATTEMPT_COOKIE = "__Host-epic-admin-attempt";

export function dashboardCookieOptions() {
  return { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 8 * 60 * 60 };
}

export function loginAttemptCookieOptions() {
  return { httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: 10 * 60 };
}

export function isValidAuthCallback(candidate, configured) {
  try {
    const actual = new URL(candidate);
    const expected = new URL(configured);
    return actual.protocol === "https:" && actual.href === expected.href && expected.protocol === "https:";
  } catch {
    return false;
  }
}

function key() {
  const encoded = process.env.ADMIN_AUTH_ENCRYPTION_KEY;
  if (!encoded) throw new Error("ADMIN_AUTH_ENCRYPTION_KEY is required");
  const value = Buffer.from(encoded, "base64");
  if (value.length !== 32) throw new Error("ADMIN_AUTH_ENCRYPTION_KEY must be 32 bytes in base64");
  return value;
}

export function sealAuthTransaction(value) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(value)), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map((part) => part.toString("base64url")).join(".");
}

export function openAuthTransaction(value) {
  const parts = value.split(".");
  if (parts.length !== 3) throw new Error("Invalid authentication transaction");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(parts[0], "base64url"));
  decipher.setAuthTag(Buffer.from(parts[1], "base64url"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(parts[2], "base64url")), decipher.final()]));
}
