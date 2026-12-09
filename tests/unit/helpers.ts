/** Shared helpers for service tests (backend-engineer may extend). Uses prisma/test.db via vitest.config.ts. */
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/db";
import type { Role } from "@/modules/users/dto";

export async function resetDb() {
  await prisma.comment.deleteMany();
  await prisma.task.deleteMany();
  await prisma.user.deleteMany();
}

let counter = 0;
export async function makeUser(opts: { role?: Role; isActive?: boolean; name?: string } = {}) {
  counter += 1;
  return prisma.user.create({
    data: {
      email: `user${counter}-${Date.now()}@flowboard.test`,
      name: opts.name ?? `User ${counter}`,
      role: opts.role ?? "MEMBER",
      isActive: opts.isActive ?? true,
      passwordHash: await bcrypt.hash("test-password", 4),
    },
  });
}
