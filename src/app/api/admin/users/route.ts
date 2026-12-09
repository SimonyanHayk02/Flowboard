import { created, ok, readJson, route } from "@/lib/http";
import { getAuthContext } from "@/lib/session";
import { adminCreateUserSchema } from "@/modules/users/schemas";
import * as users from "@/modules/users/service";

export const GET = route(async () => {
  const { user } = await getAuthContext();
  return ok(await users.listUsers(user));
});

export const POST = route(async (req) => {
  const { user } = await getAuthContext();
  users.assertAdminAccess(user);
  const input = await readJson(req, adminCreateUserSchema);
  return created(await users.createUser(user, input));
});
