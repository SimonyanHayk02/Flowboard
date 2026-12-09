import { prisma } from "@/lib/db";
import { notFound } from "@/lib/errors";
import { assertCanUseBoard, type Actor } from "@/lib/permissions";
import { toCommentDto, type CommentDto } from "./dto";
import type { CreateCommentInput } from "./schemas";

const author = { select: { id: true, name: true } } as const;

async function assertTaskExists(taskId: string) {
  const t = await prisma.task.findUnique({ where: { id: taskId }, select: { id: true } });
  if (!t) throw notFound("Task not found");
}

export async function listComments(actor: Actor, taskId: string): Promise<CommentDto[]> {
  assertCanUseBoard(actor);
  await assertTaskExists(taskId);
  const rows = await prisma.comment.findMany({
    where: { taskId },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    include: { author },
  });
  return rows.map(toCommentDto);
}

export async function createComment(actor: Actor, taskId: string, input: CreateCommentInput): Promise<CommentDto> {
  assertCanUseBoard(actor);
  await assertTaskExists(taskId);
  const row = await prisma.comment.create({
    data: { taskId, authorId: actor.id, body: input.body },
    include: { author },
  });
  return toCommentDto(row);
}
