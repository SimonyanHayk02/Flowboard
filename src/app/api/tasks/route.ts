import { created, ok, readJson, readQuery, route } from "@/lib/http";
import { getAuthContext } from "@/lib/session";
import { createTaskSchema, listTasksQuerySchema } from "@/modules/tasks/schemas";
import * as tasks from "@/modules/tasks/service";

export const GET = route(async (req) => {
  const { user } = await getAuthContext();
  const query = readQuery(req, listTasksQuerySchema);
  return ok(await tasks.listTasks(user, query));
});

export const POST = route(async (req) => {
  const { user } = await getAuthContext();
  const input = await readJson(req, createTaskSchema);
  return created(await tasks.createTask(user, input));
});
