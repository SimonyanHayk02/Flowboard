/**
 * Edge-safe JWT helpers (no Prisma, no Node APIs) — used by src/middleware.ts and src/lib/session.ts.
 * The token only identifies the user; role and isActive are always re-read from the DB (getAuthContext).
 */
import { jwtVerify, SignJWT } from "jose";

export const SESSION_COOKIE = "fb_session";
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

/** The placeholder shipped in .env.example — never accepted as a real secret (security review F1). */
export const PLACEHOLDER_SECRET = "change-me-to-a-long-random-string";

function secretKey(): Uint8Array {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32 || secret === PLACEHOLDER_SECRET) {
    throw new Error("SESSION_SECRET is missing, shorter than 32 characters or the .env.example placeholder (run `node scripts/setup.mjs`)");
  }
  return new TextEncoder().encode(secret);
}

export async function signSessionToken(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE_SECONDS}s`)
    .sign(secretKey());
}

/** Returns the user id, or null when the token is missing, malformed, expired or badly signed. */
export async function verifySessionToken(token: string | undefined | null): Promise<string | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    return typeof payload.sub === "string" && payload.sub ? payload.sub : null;
  } catch {
    return null;
  }
}
