import { ZodError } from "zod";
import { AppError } from "@/lib/errors";
import { ok, readJson, route } from "@/lib/http";
import { setSessionCookie } from "@/lib/session";
import { loginSchema } from "@/modules/auth/schemas";
import * as authService from "@/modules/auth/service";

export const POST = route(async (req) => {
  let input;
  try {
    input = await readJson(req, loginSchema);
  } catch (err) {
    // Malformed login bodies get the same generic answer as bad credentials.
    if (err instanceof ZodError) throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
    throw err;
  }
  const user = await authService.login(input);
  const res = ok(user);
  await setSessionCookie(res, user.id);
  return res;
});
