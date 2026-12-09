import { ok, route } from "@/lib/http";
import { getAuthContext } from "@/lib/session";
import * as users from "@/modules/users/service";

export const GET = route(async () => {
  const { user } = await getAuthContext();
  return ok(await users.listActiveUsers(user));
});
