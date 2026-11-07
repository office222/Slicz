import { createHash, randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { getDb } from "./db";

const scrypt = promisify(scryptCallback);
const KEYLEN = 64;
const COST = 16384;
const BLOCK_SIZE = 8;
const PARALLEL = 1;
export const SESSION_COOKIE = "slicz_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 14;

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const derived = (await scrypt(password, salt, KEYLEN, { N: COST, r: BLOCK_SIZE, p: PARALLEL, maxmem: 64 * 1024 * 1024 })) as Buffer;
  return `scrypt$${COST}$${BLOCK_SIZE}$${PARALLEL}$${salt.toString("base64url")}$${derived.toString("base64url")}`;
}

export async function verifyPassword(password: string, encoded: string): Promise<boolean> {
  const [kind, n, r, p, saltText, keyText] = encoded.split("$");
  if (kind !== "scrypt" || !n || !r || !p || !saltText || !keyText) return false;
  try {
    const expected = Buffer.from(keyText, "base64url");
    const actual = (await scrypt(password, Buffer.from(saltText, "base64url"), expected.length, {
      N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
    })) as Buffer;
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  } catch { return false; }
}

export const normalizeEmail = (email: string) => email.trim().toLowerCase();
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export function cookieHeader(token: string, secure: boolean) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_TTL_SECONDS}${secure ? "; Secure" : ""}`;
}
export function clearCookie(secure: boolean) {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure ? "; Secure" : ""}`;
}
export function readCookie(request: Request) {
  const raw = request.headers.get("cookie") || "";
  const entry = raw.split(";").map(v => v.trim()).find(v => v.startsWith(SESSION_COOKIE + "="));
  return entry ? decodeURIComponent(entry.slice(SESSION_COOKIE.length + 1)) : null;
}
export function assertSameOrigin(request: Request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  const expected = new URL(request.url).origin;
  if (origin !== expected) throw new Error("Invalid request origin");
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const id = randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000);
  await getDb().execute(
    "INSERT INTO user_sessions (id,user_id,token_hash,expires_at) VALUES (?,?,?,?)",
    [id, userId, hashToken(token), expiresAt],
  );
  return token;
}

export async function getSessionUser(request: Request) {
  const token = readCookie(request);
  if (!token) return null;
  const [rows] = await getDb().execute<any[]>(
    `SELECT u.id,u.email,u.display_name,u.account_status,s.id AS session_id
     FROM user_sessions s JOIN users u ON u.id=s.user_id
     WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at > UTC_TIMESTAMP(3)
     LIMIT 1`,
    [hashToken(token)],
  );
  const user = rows[0];
  if (!user || user.account_status !== "active") return null;
  await getDb().execute("UPDATE user_sessions SET last_seen_at=UTC_TIMESTAMP(3) WHERE id=?", [user.session_id]);
  return { id: user.id, email: user.email, displayName: user.display_name };
}
