/**
 * Edge middleware: verifies the JWT signature for page redirects only (no Prisma, no role checks).
 * The DB re-check of user/role/isActive happens in getAuthContext() / getCurrentUser() on every request.
 */
import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySessionToken } from "@/lib/jwt";

export async function middleware(req: NextRequest) {
  const userId = await verifySessionToken(req.cookies.get(SESSION_COOKIE)?.value);
  if (!userId) {
    const url = req.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/board/:path*", "/admin/:path*"],
};
