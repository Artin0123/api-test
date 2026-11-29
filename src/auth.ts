import { json } from "./utils";
import { loginBodySchema } from "./schemas";

export const SESSION_COOKIE = "atk_session";
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const SESSION_VERSION = "v1";

/** Length is allowed to leak; the byte comparison itself is constant-time. */
export function timingSafeEqual(a: any, b: any): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function hmacHex(secret: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

export async function issueSession(adminPassword: string): Promise<string> {
  const exp = String(Date.now() + SESSION_TTL_MS);
  return `${exp}.${await hmacHex(adminPassword, `${SESSION_VERSION}.${exp}`)}`;
}

export async function sessionIsValid(adminPassword: string, value: string): Promise<boolean> {
  if (!value) return false;
  const dot = value.indexOf(".");
  if (dot <= 0) return false;
  const exp = value.slice(0, dot);
  const expMs = Number(exp);
  if (!Number.isFinite(expMs) || Date.now() >= expMs) return false;
  const expected = await hmacHex(adminPassword, `${SESSION_VERSION}.${exp}`);
  return timingSafeEqual(value.slice(dot + 1), expected);
}

export function readCookie(request: Request, name: string): string {
  const header = request.headers.get("Cookie");
  if (!header) return "";
  for (const part of header.split(";")) {
    const eq = part.indexOf("=");
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return "";
}

export function sessionCookieHeader(value: string, maxAgeSeconds: number): string {
  return (
    `${SESSION_COOKIE}=${value}; Max-Age=${maxAgeSeconds}; Path=/api; ` +
    `HttpOnly; Secure; SameSite=Strict`
  );
}

export async function requireAuth(request: Request, env: any): Promise<boolean> {
  const adminPassword = (env?.ADMIN_PASSWORD || "").trim();
  if (!adminPassword) return false;

  const auth = request.headers.get("Authorization") || "";
  if (auth.startsWith("Bearer ")) {
    return timingSafeEqual(auth.slice(7), adminPassword);
  }
  return sessionIsValid(adminPassword, readCookie(request, SESSION_COOKIE));
}

export async function handleLogin(request: Request, env: any): Promise<Response> {
  const adminPassword = (env?.ADMIN_PASSWORD || "").trim();
  if (!adminPassword) return json({ error: "Unauthorized" }, 401);

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON" }, 400);
  }

  const parsed = loginBodySchema.safeParse(body);
  if (!parsed.success) {
    return json({ error: "Unauthorized" }, 401);
  }

  const password = parsed.data.password.trim();
  if (!password || !timingSafeEqual(password, adminPassword)) {
    return json({ error: "Unauthorized" }, 401);
  }

  const value = await issueSession(adminPassword);
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": sessionCookieHeader(value, Math.floor(SESSION_TTL_MS / 1000)),
    },
  });
}

export function handleLogout(): Response {
  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Set-Cookie": sessionCookieHeader("", 0),
    },
  });
}
