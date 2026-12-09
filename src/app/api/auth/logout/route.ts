import { assertMutationRequest, noContent, route } from "@/lib/http";
import { clearSessionCookie } from "@/lib/session";

export const POST = route(async (req) => {
  assertMutationRequest(req);
  const res = noContent();
  clearSessionCookie(res);
  return res;
});
