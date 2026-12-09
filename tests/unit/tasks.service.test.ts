import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import * as tasks from "@/modules/tasks/service";
import { makeUser, resetDb } from "./helpers";

const err = (p: Promise<unknown>) => p.catch((e) => e);
const create = (actor: { id: string; role: "ADMIN" | "MEMBER" }, title: string, status: "BACKLOG" | "TODO" = "TODO", extra = {}) =>
  tasks.createTask(actor, { title, description: "", status, assigneeId: null, dueDate: null, ...extra });

describe("tasks service", () => {
  beforeEach(resetDb);
  afterAll(() => prisma.$disconnect());

  it("appends created tasks at column end with gap 1024", async () => {
    const m = await makeUser();
    const a = await create(m, "a");
    const b = await create(m, "b");
    expect([a.position, b.position]).toEqual([1024, 2048]);
    expect(a.creator.id).toBe(m.id);
  });

  it("move: midpoint between neighbours", async () => {
    const m = await makeUser();
    const a = await create(m, "a");
    const b = await create(m, "b");
    const c = await create(m, "c", "BACKLOG");
    const moved = await tasks.moveTask(m, c.id, { status: "TODO", beforeId: a.id, afterId: b.id });
    expect(moved.status).toBe("TODO");
    expect(moved.position).toBe(1536);
  });

  it("move: top (afterId only), below (beforeId only), end (none)", async () => {
    const m = await makeUser();
    const a = await create(m, "a");
    const b = await create(m, "b");
    const c = await create(m, "c", "BACKLOG");
    expect((await tasks.moveTask(m, c.id, { status: "TODO", afterId: a.id })).position).toBe(512);
    expect((await tasks.moveTask(m, c.id, { status: "TODO", beforeId: b.id })).position).toBe(3072);
    expect((await tasks.moveTask(m, a.id, { status: "TODO" })).position).toBe(4096);
  });

  it("move: renumbers the column when no gap is left", async () => {
    const m = await makeUser();
    const a = await create(m, "a");
    const b = await create(m, "b");
    const x = await create(m, "x", "BACKLOG");
    await prisma.task.update({ where: { id: b.id }, data: { position: a.position + 1 } });
    const moved = await tasks.moveTask(m, x.id, { status: "TODO", beforeId: a.id, afterId: b.id });
    const col = await tasks.listTasks(m, { archived: false });
    const todo = col.filter((t) => t.status === "TODO");
    expect(todo.map((t) => t.id)).toEqual([a.id, moved.id, b.id]);
    expect(todo.map((t) => t.position)).toEqual([1024, 1536, 2048]);
  });

  it("list: equal positions are ordered by id (stable tiebreaker)", async () => {
    const m = await makeUser();
    const made = [await create(m, "t1"), await create(m, "t2"), await create(m, "t3")];
    await prisma.task.updateMany({ where: { id: { in: made.map((t) => t.id) } }, data: { position: 1024 } });
    const expected = made.map((t) => t.id).sort();
    for (let i = 0; i < 3; i++) {
      const todo = (await tasks.listTasks(m, { archived: false })).filter((t) => t.status === "TODO");
      expect(todo.map((t) => t.id)).toEqual(expected);
    }
  });

  it("list: q searches title and description; assigneeId filters by assignee", async () => {
    const m = await makeUser();
    const other = await makeUser();
    const a = await create(m, "Fix login bug", "TODO", { assigneeId: m.id });
    const b = await create(m, "Write docs", "TODO", { description: "explain the LOGIN flow", assigneeId: other.id });
    await create(m, "Unrelated", "BACKLOG", { assigneeId: m.id });
    const byQ = await tasks.listTasks(m, { archived: false, q: "login" });
    expect(byQ.map((t) => t.id).sort()).toEqual([a.id, b.id].sort());
    const mine = await tasks.listTasks(m, { archived: false, assigneeId: m.id });
    expect(mine.every((t) => t.assignee?.id === m.id)).toBe(true);
    expect(mine).toHaveLength(2);
    const both = await tasks.listTasks(m, { archived: false, q: "login", assigneeId: m.id });
    expect(both.map((t) => t.id)).toEqual([a.id]);
  });

  it("move: INVALID_NEIGHBOUR cases", async () => {
    const m = await makeUser();
    const a = await create(m, "a");
    const b = await create(m, "b");
    const other = await create(m, "o", "BACKLOG");
    const arch = await create(m, "arch");
    await tasks.archiveTask(m, arch.id);
    const cases = [
      { status: "TODO" as const, beforeId: other.id }, // wrong column
      { status: "TODO" as const, beforeId: arch.id }, // archived
      { status: "TODO" as const, beforeId: a.id, afterId: a.id }, // equal positions
      { status: "TODO" as const, beforeId: b.id, afterId: a.id }, // reversed
      { status: "TODO" as const, afterId: "nope" }, // unknown
    ];
    for (const c of cases) {
      expect(await err(tasks.moveTask(m, a.id === c.beforeId && !c.afterId ? b.id : other.id, c))).toMatchObject({ status: 400, code: "INVALID_NEIGHBOUR" });
    }
    // task itself as neighbour
    expect(await err(tasks.moveTask(m, a.id, { status: "TODO", beforeId: a.id }))).toMatchObject({ code: "INVALID_NEIGHBOUR" });
  });

  it("move: archived task -> 409 TASK_ARCHIVED", async () => {
    const m = await makeUser();
    const a = await create(m, "a");
    await tasks.archiveTask(m, a.id);
    expect(await err(tasks.moveTask(m, a.id, { status: "DONE" }))).toMatchObject({ status: 409, code: "TASK_ARCHIVED" });
    expect(await err(tasks.updateTask(m, a.id, { title: "x" }))).toMatchObject({ status: 409, code: "TASK_ARCHIVED" });
    expect(await err(tasks.archiveTask(m, a.id))).toMatchObject({ code: "TASK_ARCHIVED" });
  });

  it("restore goes to column end; non-archived -> TASK_NOT_ARCHIVED", async () => {
    const m = await makeUser();
    const a = await create(m, "a");
    await create(m, "b");
    expect(await err(tasks.restoreTask(m, a.id))).toMatchObject({ status: 409, code: "TASK_NOT_ARCHIVED" });
    await tasks.archiveTask(m, a.id);
    const r = await tasks.restoreTask(m, a.id);
    expect(r.archivedAt).toBeNull();
    expect(r.position).toBe(3072);
  });

  it("archive permissions: creator, assignee, admin ok; other member 403", async () => {
    const creator = await makeUser();
    const assignee = await makeUser();
    const other = await makeUser();
    const admin = await makeUser({ role: "ADMIN" });
    const mk = () => create(creator, "t", "TODO", { assigneeId: assignee.id });
    const t1 = await mk();
    expect(await err(tasks.archiveTask(other, t1.id))).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect((await tasks.archiveTask(creator, t1.id)).archivedAt).not.toBeNull();
    expect(await err(tasks.restoreTask(other, t1.id))).toMatchObject({ status: 403 });
    const t2 = await mk();
    expect((await tasks.archiveTask(assignee, t2.id)).archivedAt).not.toBeNull();
    const t3 = await mk();
    expect((await tasks.archiveTask(admin, t3.id)).archivedAt).not.toBeNull();
  });

  it("assignee rules: inactive 409, unknown 400, unchanged inactive allowed", async () => {
    const m = await makeUser();
    const off = await makeUser({ isActive: false });
    expect(await err(create(m, "t", "TODO", { assigneeId: off.id }))).toMatchObject({ status: 409, code: "INACTIVE_ASSIGNEE" });
    expect(await err(create(m, "t", "TODO", { assigneeId: "ghost" }))).toMatchObject({ status: 400, code: "ASSIGNEE_NOT_FOUND" });
    const t = await create(m, "t");
    expect(await err(tasks.updateTask(m, t.id, { assigneeId: off.id }))).toMatchObject({ code: "INACTIVE_ASSIGNEE" });
    await prisma.task.update({ where: { id: t.id }, data: { assigneeId: off.id } });
    const u = await tasks.updateTask(m, t.id, { title: "new" });
    expect(u.assignee).toMatchObject({ id: off.id, isActive: false });
    expect(await err(tasks.getTask(m, "missing"))).toBeInstanceOf(AppError);
  });
});
