import { ok, readJson, route } from "@/lib/http";
import { getAuthContext } from "@/lib/session";
import { updateTaskSchema } from "@/modules/tasks/schemas";
import * as tasks from "@/modules/tasks/service";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const { user } = await getAuthContext();
  return ok(await tasks.getTask(user, params.id));
});

export const PATCH = route<{ id: string }>(async (req, { params }) => {
  const { user } = await getAuthContext();
  const input = await readJson(req, updateTaskSchema);
  return ok(await tasks.updateTask(user, params.id, input));
});
