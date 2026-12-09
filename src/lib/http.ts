import { NextResponse, type NextRequest } from "next/server";
import { ZodError, type ZodType } from "zod";
import { AppError, badRequest } from "@/lib/errors";

export function ok<T>(data: T, status: 200 | 201 = 200): NextResponse {
  return NextResponse.json({ data }, { status });
}

export const created = <T>(data: T) => ok(data, 201);

export function noContent(): NextResponse {
  return new NextResponse(null, { status: 204 });
}

export function errorResponse(err: unknown): NextResponse {
  if (err instanceof AppError) {
    const body: { code: string; message: string; details?: unknown } = { code: err.code, message: err.message };
    if (err.details !== undefined) body.details = err.details;
    return NextResponse.json({ error: body }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION_ERROR",
          message: "Invalid input",
          details: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        },
      },
      { status: 400 },
    );
  }
  console.error(err);
  return NextResponse.json({ error: { code: "INTERNAL_ERROR", message: "Unexpected server error" } }, { status: 500 });
}

/**
 * Same-origin + JSON-only guard for every mutation (POST/PATCH/PUT/DELETE).
 * - Origin header, when present, must match the request host (else 403 FORBIDDEN_ORIGIN).
 * - Sec-Fetch-Site, when present, must be same-origin or none (else 403 FORBIDDEN_ORIGIN).
 * - Content-Type must be application/json (else 400 INVALID_CONTENT_TYPE). Clients send `{}` for body-less actions.
 */
export function assertMutationRequest(req: NextRequest | Request): void {
  // Host header only: x-forwarded-host is client-controllable without a trusted proxy (security review F6).
  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  if (origin) {
    let originHost: string | null = null;
    try {
      originHost = new URL(origin).host;
    } catch {
      originHost = null;
    }
    if (!host || originHost !== host) throw new AppError(403, "FORBIDDEN_ORIGIN", "Cross-origin request rejected");
  }
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin" && site !== "none") {
    throw new AppError(403, "FORBIDDEN_ORIGIN", "Cross-origin request rejected");
  }
  const type = req.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) {
    throw badRequest("INVALID_CONTENT_TYPE", "Content-Type must be application/json");
  }
}

/** Max JSON body size for every mutation (security review F4: unbounded req.text() on unauthenticated login). */
export const MAX_BODY_BYTES = 64 * 1024;

const tooLarge = () => badRequest("PAYLOAD_TOO_LARGE", `Request body exceeds ${MAX_BODY_BYTES} bytes`);

/** Reads the body as text, stopping (400 PAYLOAD_TOO_LARGE) as soon as it exceeds MAX_BODY_BYTES. */
async function readCappedText(req: NextRequest | Request): Promise<string> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_BODY_BYTES) throw tooLarge();
  if (!req.body) return "";
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel().catch(() => undefined);
      throw tooLarge();
    }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder().decode(all);
}

/** Mutation guard + size cap + JSON parse + Zod parse (schemas are .strict(), so unknown fields are a 400). */
export async function readJson<T>(req: NextRequest | Request, schema: ZodType<T>): Promise<T> {
  assertMutationRequest(req);
  const text = await readCappedText(req);
  let body: unknown;
  try {
    body = text.trim() === "" ? {} : JSON.parse(text);
  } catch {
    throw badRequest("INVALID_JSON", "Request body is not valid JSON");
  }
  return schema.parse(body);
}

/** Parses URLSearchParams into a plain object and validates it. */
export function readQuery<T>(req: NextRequest | Request, schema: ZodType<T>): T {
  const url = new URL(req.url);
  return schema.parse(Object.fromEntries(url.searchParams.entries()));
}

type RouteCtx<P> = { params: Promise<P> };

/** Wraps a handler so any thrown AppError/ZodError becomes the contract error shape. */
export function route<P = Record<string, never>>(
  fn: (req: NextRequest, ctx: { params: P }) => Promise<NextResponse>,
) {
  return async (req: NextRequest, ctx: RouteCtx<P>): Promise<NextResponse> => {
    try {
      const params = ctx?.params ? await ctx.params : ({} as P);
      return await fn(req, { params });
    } catch (err) {
      return errorResponse(err);
    }
  };
}
