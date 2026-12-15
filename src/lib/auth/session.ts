// Account sessions: a signed, expiring cookie that names the user. Uses Web Crypto only.
//
// Cookie value: "<userId>.<sessionVersion>.<expiresAtMs>.<base64url HMAC-SHA256 of the first three>".
// The HMAC key is AUTH_SECRET (or, on older installs, a hash of APP_PASSWORD). Bumping a user's
// sessionVersion (password change, "sign out everywhere") makes their old cookies stop working.

export const SESSION_COOKIE = "nw_session";
const SESSION_DAYS = 30;

const enc = new TextEncoder();

function b64url(buf: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(buf)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** The key that signs session cookies, or null when a production server has none set. */
export function sessionSecret(env: Record<string, string | undefined> = process.env): string | null {
  const s = env.AUTH_SECRET?.trim();
  if (s) return s;
  const pw = env.APP_PASSWORD?.trim();
  if (pw) return `pw:${pw}`;
  return env.NODE_ENV === "production" ? null : "dev-only-secret";
}

/** The old site password, now only used once to claim the data of the original single-owner install. */
export function legacyPassword(env: Record<string, string | undefined> = process.env): string | null {
  return env.APP_PASSWORD?.trim() || null;
}

async function key(secret: string) {
  const raw = await crypto.subtle.digest("SHA-256", enc.encode(secret));
  return crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
}

async function sign(payload: string, secret: string) {
  return b64url(await crypto.subtle.sign("HMAC", await key(secret), enc.encode(payload)));
}

/** Constant-time string comparison (lengths are not secret here). */
export function safeEqual(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

export async function createSession(userId: string, version: number, secret: string, now = Date.now()): Promise<{ value: string; expires: Date }> {
  const exp = now + SESSION_DAYS * 86_400_000;
  const payload = `${userId}.${version}.${exp}`;
  return { value: `${payload}.${await sign(payload, secret)}`, expires: new Date(exp) };
}

export async function verifySession(value: string | undefined, secret: string, now = Date.now()): Promise<{ userId: string; version: number } | null> {
  if (!value) return null;
  const parts = value.split(".");
  if (parts.length !== 4) return null;
  const [userId, version, exp, sig] = parts;
  if (!/^[a-z0-9]+$/i.test(userId) || !/^\d+$/.test(version) || !/^\d+$/.test(exp) || Number(exp) < now) return null;
  if (!safeEqual(sig, await sign(`${userId}.${version}.${exp}`, secret))) return null;
  return { userId, version: Number(version) };
}

/** Only allow redirects back into this app after signing in. */
export function safeNext(next: string | null | undefined): string {
  return next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/login") && !next.startsWith("/register") && !next.startsWith("/forgot-password") && !next.startsWith("/reset-password") ? next : "/dashboard";
}

/**
 * Cron endpoints: with CRON_SECRET, require `Authorization: Bearer <secret>`. Without it, they only
 * run in development or with RIFT_LEDGER_OPEN=1 (a trusted machine) — never on a public server.
 */
export function cronAuthorized(authorization: string | null, env: Record<string, string | undefined> = process.env): boolean {
  const secret = env.CRON_SECRET?.trim();
  if (secret) return safeEqual(authorization ?? "", `Bearer ${secret}`);
  return env.NODE_ENV !== "production" || env.RIFT_LEDGER_OPEN === "1";
}
