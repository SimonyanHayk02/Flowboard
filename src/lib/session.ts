import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { unauthorized } from "@/lib/errors";
import { SESSION_COOKIE, SESSION_MAX_AGE_SECONDS, signSessionToken, verifySessionToken } from "@/lib/jwt";
import type { Role } from "@/modules/users/dto";

/** The authenticated caller, re-read from the DB on every request. */
export interface AuthContext {
  user: { id: string; email: string; name: string; role: Role };
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
  };
}

export async function setSessionCookie(res: NextResponse, userId: string): Promise<void> {
  const token = await signSessionToken(userId);
  res.cookies.set(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: SESSION_MAX_AGE_SECONDS });
}

export function clearSessionCookie(res: NextResponse): void {
  res.cookies.set(SESSION_COOKIE, "", { ...cookieOptions(), maxAge: 0 });
}

/** Verifies the cookie and re-checks the user (exists, active, current role) in the DB. Null if not signed in. */
export async function getCurrentUser(): Promise<AuthContext["user"] | null> {
  const store = await cookies();
  const userId = await verifySessionToken(store.get(SESSION_COOKIE)?.value);
  if (!userId) return null;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, role: true, isActive: true },
  });
  if (!user || !user.isActive) return null;
  return { id: user.id, email: user.email, name: user.name, role: user.role };
}

/** For route handlers: throws AppError 401 when there is no valid session or the user is inactive. */
export async function getAuthContext(): Promise<AuthContext> {
  const user = await getCurrentUser();
  if (!user) throw unauthorized();
  return { user };
}
