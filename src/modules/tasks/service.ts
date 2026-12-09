import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { AppError, badRequest, conflict, notFound } from "@/lib/errors";
import { assertCanArchiveTask, assertCanUseBoard, type Actor } from "@/lib/permissions";
import { fromDateOnly, toTaskDto, TASK_STATUSES, type TaskDto, type TaskStatus } from "./dto";
import type { CreateTaskInput, ListTasksQuery, MoveTaskInput, UpdateTaskInput } from "./schemas";

const GAP = 1024;

const taskInclude = {
  assignee: { select: { id: true, name: true, isActive: true } },
  creator: { select: { id: true, name: true, isActive: true } },
  _count: { select: { comments: true } },
} satisfies Prisma.TaskInclude;

type Tx = Prisma.TransactionClient;

async function loadTask(db: Tx | typeof prisma, id: string) {
  const task = await db.task.findUnique({ where: { id }, include: taskInclude });
  if (!task) throw notFound("Task not found");
  return task;
}

async function assertAssignable(db: Tx | typeof prisma, assigneeId: string) {
  const u = await db.user.findUnique({ where: { id: assigneeId }, select: { isActive: true } });
  if (!u) throw badRequest("ASSIGNEE_NOT_FOUND", "Assignee does not exist");
  if (!u.isActive) throw conflict("INACTIVE_ASSIGNEE", "Cannot assign a task to an inactive user");
}

async function lastPosition(db: Tx, status: TaskStatus, excludeId?: string): Promise<number> {
  const last = await db.task.findFirst({
    where: { status, archivedAt: null, ...(excludeId ? { id: { not: excludeId } } : {}) },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  return last ? last.position + GAP : GAP;
}

export async function listTasks(actor: Actor, query: ListTasksQuery): Promise<TaskDto[]> {
  assertCanUseBoard(actor);
  const where: Prisma.TaskWhereInput = { archivedAt: query.archived ? { not: null } : null };
  if (query.assigneeId) where.assigneeId = query.assigneeId;
  if (query.q) where.OR = [{ title: { contains: query.q } }, { description: { contains: query.q } }];
  const rows = await prisma.task.findMany({ where, include: taskInclude });
  const order = (s: TaskStatus) => TASK_STATUSES.indexOf(s);
  // id is the final tiebreaker, so rows with equal sort keys can never swap order between requests.
  const byId = (a: { id: string }, b: { id: string }) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
  rows.sort((a, b) =>
    query.archived
      ? (b.archivedAt?.getTime() ?? 0) - (a.archivedAt?.getTime() ?? 0) || byId(a, b)
      : order(a.status) - order(b.status) || a.position - b.position || byId(a, b),
  );
  return rows.map(toTaskDto);
}

export async function getTask(actor: Actor, id: string): Promise<TaskDto> {
  assertCanUseBoard(actor);
  return toTaskDto(await loadTask(prisma, id));
}

export async function createTask(actor: Actor, input: CreateTaskInput): Promise<TaskDto> {
  assertCanUseBoard(actor);
  if (input.assigneeId) await assertAssignable(prisma, input.assigneeId);
  const id = await prisma.$transaction(async (tx) => {
    const position = await lastPosition(tx, input.status);
    const t = await tx.task.create({
      data: {
        title: input.title,
        description: input.description,
        status: input.status,
        position,
        assigneeId: input.assigneeId,
        creatorId: actor.id,
        dueDate: input.dueDate ? fromDateOnly(input.dueDate) : null,
      },
      select: { id: true },
    });
    return t.id;
  });
  return toTaskDto(await loadTask(prisma, id));
}

export async function updateTask(actor: Actor, id: string, input: UpdateTaskInput): Promise<TaskDto> {
  assertCanUseBoard(actor);
  const task = await loadTask(prisma, id);
  if (task.archivedAt) throw conflict("TASK_ARCHIVED", "Archived tasks cannot be edited");
  const data: Prisma.TaskUncheckedUpdateInput = {};
  if (input.title !== undefined) data.title = input.title;
  if (input.description !== undefined) data.description = input.description;
  if (input.dueDate !== undefined) data.dueDate = input.dueDate ? fromDateOnly(input.dueDate) : null;
  if (input.assigneeId !== undefined) {
    if (input.assigneeId !== task.assigneeId && input.assigneeId !== null) {
      await assertAssignable(prisma, input.assigneeId);
    }
    data.assigneeId = input.assigneeId;
  }
  const updated = await prisma.task.update({ where: { id }, data, include: taskInclude });
  return toTaskDto(updated);
}

export async function moveTask(actor: Actor, id: string, input: MoveTaskInput): Promise<TaskDto> {
  assertCanUseBoard(actor);
  await prisma.$transaction(async (tx) => {
    const task = await tx.task.findUnique({ where: { id }, select: { id: true, archivedAt: true } });
    if (!task) throw notFound("Task not found");
    if (task.archivedAt) throw conflict("TASK_ARCHIVED", "Archived tasks cannot be moved");

    const loadNeighbour = async (nid: string | null | undefined) => {
      if (!nid) return null;
      const n = await tx.task.findUnique({ where: { id: nid }, select: { id: true, status: true, archivedAt: true, position: true } });
      if (!n || n.id === id || n.archivedAt || n.status !== input.status) {
        throw badRequest("INVALID_NEIGHBOUR", "Neighbour must be another active task in the target column");
      }
      return n;
    };
    const before = await loadNeighbour(input.beforeId);
    const after = await loadNeighbour(input.afterId);
    if (before && after && before.position >= after.position) {
      throw badRequest("INVALID_NEIGHBOUR", "beforeId must be positioned above afterId");
    }

    const col = { status: input.status, archivedAt: null, id: { not: id } } satisfies Prisma.TaskWhereInput;

    const compute = async (): Promise<{ position: number } | { gap: false }> => {
      let prev: number;
      let next: number | null;
      if (!before && !after) return { position: await lastPosition(tx, input.status, id) };
      const b = before ? await tx.task.findUnique({ where: { id: before.id }, select: { position: true } }) : null;
      const a = after ? await tx.task.findUnique({ where: { id: after.id }, select: { position: true } }) : null;
      if (b && a) {
        prev = b.position;
        next = a.position;
      } else if (b) {
        prev = b.position;
        const succ = await tx.task.findFirst({ where: { ...col, position: { gt: prev } }, orderBy: { position: "asc" }, select: { position: true } });
        next = succ ? succ.position : null;
      } else {
        next = a!.position;
        const pred = await tx.task.findFirst({ where: { ...col, position: { lt: next } }, orderBy: { position: "desc" }, select: { position: true } });
        prev = pred ? pred.position : 0;
      }
      if (next === null) return { position: prev + GAP };
      if (next - prev < 2) return { gap: false };
      return { position: Math.floor((prev + next) / 2) };
    };

    let result = await compute();
    if (!("position" in result)) {
      const rows = await tx.task.findMany({ where: col, orderBy: [{ position: "asc" }, { id: "asc" }], select: { id: true } });
      for (let i = 0; i < rows.length; i++) {
        await tx.task.update({ where: { id: rows[i].id }, data: { position: (i + 1) * GAP } });
      }
      result = await compute();
      if (!("position" in result)) throw new AppError(500, "INTERNAL_ERROR", "Could not compute position");
    }
    await tx.task.update({ where: { id }, data: { status: input.status, position: result.position } });
  });
  return toTaskDto(await loadTask(prisma, id));
}

export async function archiveTask(actor: Actor, id: string): Promise<TaskDto> {
  assertCanUseBoard(actor);
  const task = await loadTask(prisma, id);
  assertCanArchiveTask(actor, task);
  if (task.archivedAt) throw conflict("TASK_ARCHIVED", "Task is already archived");
  const updated = await prisma.task.update({ where: { id }, data: { archivedAt: new Date() }, include: taskInclude });
  return toTaskDto(updated);
}

export async function restoreTask(actor: Actor, id: string): Promise<TaskDto> {
  assertCanUseBoard(actor);
  const task = await loadTask(prisma, id);
  assertCanArchiveTask(actor, task);
  if (!task.archivedAt) throw conflict("TASK_NOT_ARCHIVED", "Task is not archived");
  await prisma.$transaction(async (tx) => {
    const position = await lastPosition(tx, task.status, id);
    await tx.task.update({ where: { id }, data: { archivedAt: null, position } });
  });
  return toTaskDto(await loadTask(prisma, id));
}
