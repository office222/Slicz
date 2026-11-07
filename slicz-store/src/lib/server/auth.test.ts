import { describe, it, expect } from "bun:test";
import { hashPassword, verifyPassword, normalizeEmail, hashToken, readCookie } from "./auth";

describe("SLICZ authentication primitives", () => {
  it("hashes passwords and verifies only the correct password", async () => {
    const encoded = await hashPassword("correct horse battery staple");
    expect(encoded).not.toContain("correct horse");
    expect(await verifyPassword("correct horse battery staple", encoded)).toBe(true);
    expect(await verifyPassword("incorrect password", encoded)).toBe(false);
  });
  it("normalizes email consistently", () => {
    expect(normalizeEmail("  Person@Example.COM ")).toBe("person@example.com");
  });
  it("hashes opaque tokens deterministically without storing the token", () => {
    expect(hashToken("opaque-token")).toHaveLength(64);
    expect(hashToken("opaque-token")).toBe(hashToken("opaque-token"));
    expect(hashToken("opaque-token")).not.toBe("opaque-token");
  });
  it("reads only the SLICZ session cookie", () => {
    const req = new Request("https://example.test", { headers: { cookie: "other=x; slicz_session=abc123" } });
    expect(readCookie(req)).toBe("abc123");
  });
});
