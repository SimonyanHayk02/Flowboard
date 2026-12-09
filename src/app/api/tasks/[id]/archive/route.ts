import { ok, readJson, route } from "@/lib/http";
import { getAuthContext } from "@/lib/session";
import { emptyBodySchema } from "@/modules/tasks/schemas";
import * as tasks from "@/modules/tasks/service";

export const POST = route<{ id: string }>(async (req, { params }) => {
  const { user } = await getAuthContext();
  await readJson(req, emptyBodySchema);
  return ok(await tasks.archiveTask(user, params.id));
});
