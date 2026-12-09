import { ok, readJson, route } from "@/lib/http";
import { getAuthContext } from "@/lib/session";
import { adminUpdateUserSchema } from "@/modules/users/schemas";
import * as users from "@/modules/users/service";

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const { user } = await getAuthContext();
  users.assertAdminAccess(user);
  const input = await readJson(req, adminUpdateUserSchema);
  return ok(await users.updateUser(user, params.id, input));
});
