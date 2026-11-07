import { createFileRoute } from "@tanstack/react-router";
import { randomUUID } from "node:crypto";
import { getDb } from "@/lib/server/db";
import {
  assertSameOrigin, clearCookie, cookieHeader, createSession, getSessionUser,
  hashPassword, normalizeEmail, readCookie, hashToken, SESSION_COOKIE, verifyPassword,
} from "@/lib/server/auth";

const json = (body: unknown, status = 200, headers?: HeadersInit) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...headers } });
const secure = () => process.env.NODE_ENV === "production";
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const Route = createFileRoute("/api/auth")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        try {
          const user = await getSessionUser(request);
          return json({ user });
        } catch (error) {
          console.error("auth session lookup failed", error);
          return json({ error: "Authentication service unavailable" }, 503);
        }
      },
      POST: async ({ request }) => {
        try {
          assertSameOrigin(request);
          const body = await request.json() as { action?: string; email?: string; password?: string; displayName?: string };
          const email = normalizeEmail(String(body.email || ""));
          const password = String(body.password || "");
          if (!emailPattern.test(email) || email.length > 254) return json({ error: "Enter a valid email address." }, 400);
          if (password.length < 8 || Buffer.byteLength(password, "utf8") > 1024) return json({ error: "Password must be at least 8 characters." }, 400);
          const db = getDb();
          if (body.action === "register") {
            const [existing] = await db.execute<any[]>("SELECT id FROM users WHERE email_normalized=? LIMIT 1", [email]);
            if (existing.length) return json({ error: "An account with that email already exists." }, 409);
            const id = randomUUID();
            const passwordHash = await hashPassword(password);
            try {
              await db.execute("INSERT INTO users (id,email,email_normalized,password_hash,display_name) VALUES (?,?,?,?,?)",
                [id, email, email, passwordHash, String(body.displayName || "").trim().slice(0,120) || null]);
            } catch (error: any) {
              if (error?.code === "ER_DUP_ENTRY") return json({ error: "An account with that email already exists." }, 409);
              throw error;
            }
            const token = await createSession(id);
            return json({ user: { id, email } }, 201, { "set-cookie": cookieHeader(token, secure()) });
          }
          if (body.action === "login") {
            const [rows] = await db.execute<any[]>("SELECT id,email,password_hash,account_status FROM users WHERE email_normalized=? LIMIT 1", [email]);
            const user = rows[0];
            if (!user || user.account_status !== "active" || !(await verifyPassword(password, user.password_hash)))
              return json({ error: "Email or password is incorrect." }, 401);
            const token = await createSession(user.id);
            return json({ user: { id: user.id, email: user.email } }, 200, { "set-cookie": cookieHeader(token, secure()) });
          }
          return json({ error: "Unknown authentication action." }, 400);
        } catch (error) {
          if (error instanceof Error && error.message === "Invalid request origin") return json({ error: "Invalid request origin." }, 403);
          console.error("auth request failed", error);
          return json({ error: "Authentication service unavailable." }, 503);
        }
      },
      DELETE: async ({ request }) => {
        try {
          assertSameOrigin(request);
          const token = readCookie(request);
          if (token) await getDb().execute("UPDATE user_sessions SET revoked_at=UTC_TIMESTAMP(3) WHERE token_hash=? AND revoked_at IS NULL", [hashToken(token)]);
          return json({ ok: true }, 200, { "set-cookie": clearCookie(secure()) });
        } catch (error) {
          console.error("auth logout failed", error);
          return json({ error: "Authentication service unavailable." }, 503, { "set-cookie": clearCookie(secure()) });
        }
      },
    },
  },
});
