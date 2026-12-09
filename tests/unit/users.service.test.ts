import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import * as comments from "@/modules/comments/service";
import * as tasks from "@/modules/tasks/service";
import * as users from "@/modules/users/service";
import { makeUser, resetDb } from "./helpers";

const err = (p: Promise<unknown>) => p.catch((e) => e);

describe("users service", () => {
  beforeEach(resetDb);
  afterAll(() => prisma.$disconnect());

  it("admin endpoints reject members with 403", async () => {
    const m = await makeUser();
    expect(await err(users.listUsers(m))).toMatchObject({ status: 403, code: "FORBIDDEN" });
    expect(await err(users.createUser(m, { email: "a@flowboard.test", name: "A", password: "password1", role: "MEMBER" }))).toMatchObject({ status: 403 });
    expect(await err(users.updateUser(m, m.id, { name: "x" }))).toMatchObject({ status: 403 });
  });

  it("create: EMAIL_TAKEN, no passwordHash in DTOs", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    const dto = await users.createUser(admin, { email: "new@flowboard.test", name: "New", password: "password1", role: "MEMBER" });
    expect(JSON.stringify(dto)).not.toContain("passwordHash");
    expect(await err(users.createUser(admin, { email: "new@flowboard.test", name: "N2", password: "password1", role: "MEMBER" }))).toMatchObject({ status: 409, code: "EMAIL_TAKEN" });
    expect(JSON.stringify(await users.listUsers(admin))).not.toContain("passwordHash");
    const upd = await users.updateUser(admin, dto.id, { password: "another-pass1", name: "Renamed" });
    expect(JSON.stringify(upd)).not.toContain("passwordHash");
    expect(upd.name).toBe("Renamed");
  });

  it("SELF_CHANGE and LAST_ADMIN", async () => {
    const admin = await makeUser({ role: "ADMIN" });
    expect(await err(users.updateUser(admin, admin.id, { role: "MEMBER" }))).toMatchObject({ status: 409, code: "SELF_CHANGE" });
    expect(await err(users.updateUser(admin, admin.id, { isActive: false }))).toMatchObject({ status: 409, code: "SELF_CHANGE" });
    const other = await makeUser({ role: "ADMIN" });
    // other admin demotes admin -> fine (still one admin left: other)
    await users.updateUser(other, admin.id, { role: "MEMBER" });
    // now other is the only admin; a (stale) admin actor cannot be simulated except via the same id, so test guard directly
    const ghost = { id: "someone-else", role: "ADMIN" as const };
    expect(await err(users.updateUser(ghost, other.id, { isActive: false }))).toMatchObject({ status: 409, code: "LAST_ADMIN" });
    expect(await err(users.updateUser(ghost, other.id, { role: "MEMBER" }))).toMatchObject({ status: 409, code: "LAST_ADMIN" });
    expect(await err(users.updateUser(other, "missing", { name: "x" }))).toMatchObject({ status: 404 });
  });

  it("GET users lists only active users", async () => {
    const a = await makeUser({ name: "Zed" });
    await makeUser({ isActive: false });
    const list = await users.listActiveUsers(a);
    expect(list).toEqual([{ id: a.id, name: "Zed" }]);
  });

  it("comments: create/list, 404 on unknown task", async () => {
    const m = await makeUser();
    const t = await tasks.createTask(m, { title: "t", description: "", status: "TODO", assigneeId: null, dueDate: null });
    const c = await comments.createComment(m, t.id, { body: "hi" });
    expect(c.author.id).toBe(m.id);
    expect((await comments.listComments(m, t.id)).map((x) => x.id)).toEqual([c.id]);
    expect(await err(comments.listComments(m, "nope"))).toMatchObject({ status: 404 });
    expect(await err(comments.createComment(m, "nope", { body: "x" }))).toMatchObject({ status: 404 });
    expect((await tasks.getTask(m, t.id)).commentCount).toBe(1);
  });
});
