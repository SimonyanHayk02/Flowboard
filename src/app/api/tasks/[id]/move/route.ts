import { ok, readJson, route } from "@/lib/http";
import { getAuthContext } from "@/lib/session";
import { moveTaskSchema } from "@/modules/tasks/schemas";
import * as tasks from "@/modules/tasks/service";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const { user } = await getAuthContext();
  const input = await readJson(req, moveTaskSchema);
  return ok(await tasks.moveTask(user, params.id, input));
});
