/** Regression tests for the stage-5 security review findings (F1, F2, F4, F6). */
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { AppError } from "@/lib/errors";
import { MAX_BODY_BYTES, readJson } from "@/lib/http";
import { PLACEHOLDER_SECRET, signSessionToken, verifySessionToken } from "@/lib/jwt";
import { assertAdminAccess } from "@/modules/users/service";

const jsonReq = (body: string, headers: Record<string, string> = {}) =>
  new Request("http://localhost:3000/api/x", {
    method: "POST",
    headers: { "content-type": "application/json", host: "localhost:3000", ...headers },
    body,
  });

describe("F1: placeholder session secret is rejected", () => {
  const original = process.env.SESSION_SECRET;
  afterEach(() => {
    process.env.SESSION_SECRET = original;
  });

  it("refuses to sign or verify with the .env.example placeholder", async () => {
    const token = await signSessionToken("user-1");
    process.env.SESSION_SECRET = PLACEHOLDER_SECRET;
    await expect(signSessionToken("user-1")).rejects.toThrow(/SESSION_SECRET/);
    await expect(verifySessionToken(token)).resolves.toBeNull();
  });
});

describe("F2: admin access is checked before the body", () => {
  it("throws 403 FORBIDDEN for a member", () => {
    const err = (() => {
      try {
        assertAdminAccess({ id: "m", role: "MEMBER" });
      } catch (e) {
        return e;
      }
    })();
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(() => assertAdminAccess({ id: "a", role: "ADMIN" })).not.toThrow();
  });
});

describe("F4: request body size cap", () => {
  const schema = z.object({ a: z.string() }).strict();

  it("rejects a body over the cap with 400 PAYLOAD_TOO_LARGE", async () => {
    const big = JSON.stringify({ a: "x".repeat(MAX_BODY_BYTES + 10) });
    await expect(readJson(jsonReq(big), schema)).rejects.toMatchObject({ status: 400, code: "PAYLOAD_TOO_LARGE" });
  });

  it("still parses a normal body", async () => {
    await expect(readJson(jsonReq('{"a":"ok"}'), schema)).resolves.toEqual({ a: "ok" });
  });
});

describe("F6: origin is compared with Host only", () => {
  it("ignores a spoofed x-forwarded-host", async () => {
    const req = jsonReq('{"a":"x"}', { origin: "http://evil.test", "x-forwarded-host": "evil.test" });
    await expect(readJson(req, z.object({ a: z.string() }))).rejects.toMatchObject({ status: 403, code: "FORBIDDEN_ORIGIN" });
  });
});
