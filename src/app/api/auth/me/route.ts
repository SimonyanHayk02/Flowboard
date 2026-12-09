import { ok, route } from "@/lib/http";
import { getAuthContext } from "@/lib/session";
import type { AuthUserDto } from "@/modules/users/dto";

export const GET = route(async () => {
  const { user } = await getAuthContext();
  const dto: AuthUserDto = user;
  return ok(dto);
});
