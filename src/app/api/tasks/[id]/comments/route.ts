import { created, ok, readJson, route } from "@/lib/http";
import { getAuthContext } from "@/lib/session";
import { createCommentSchema } from "@/modules/comments/schemas";
import * as comments from "@/modules/comments/service";

export const GET = route<{ id: string }>(async (_req, { params }) => {
  const { user } = await getAuthContext();
  return ok(await comments.listComments(user, params.id));
});

export const POST = route<{ id: string }>(async (req, { params }) => {
  const { user } = await getAuthContext();
  const input = await readJson(req, createCommentSchema);
  return created(await comments.createComment(user, params.id, input));
});
