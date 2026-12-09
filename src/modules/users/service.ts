import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { conflict, notFound } from "@/lib/errors";
import { assertAdmin, assertCanUseBoard, type Actor } from "@/lib/permissions";
import { hashPassword } from "@/modules/auth/service";
import { toAdminUserDto, toUserOptionDto, type AdminUserDto, type UserOptionDto } from "./dto";
import type { AdminCreateUserInput, AdminUpdateUserInput } from "./schemas";

const adminSelect = {
  id: true,
  email: true,
  name: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

/** Called by /api/admin/* handlers before parsing the body, so members always get 403 (security review F2). */
export function assertAdminAccess(actor: Actor): void {
  assertAdmin(actor);
}

export async function listActiveUsers(actor: Actor): Promise<UserOptionDto[]> {
  assertCanUseBoard(actor);
  const rows = await prisma.user.findMany({
    where: { isActive: true },
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return rows.map(toUserOptionDto);
}

export async function listUsers(actor: Actor): Promise<AdminUserDto[]> {
  assertAdmin(actor);
  const rows = await prisma.user.findMany({ orderBy: { createdAt: "asc" }, select: adminSelect });
  return rows.map(toAdminUserDto);
}

export async function createUser(actor: Actor, input: AdminCreateUserInput): Promise<AdminUserDto> {
  assertAdmin(actor);
  const taken = await prisma.user.findUnique({ where: { email: input.email }, select: { id: true } });
  if (taken) throw conflict("EMAIL_TAKEN", "Email is already in use");
  const passwordHash = await hashPassword(input.password);
  try {
    const row = await prisma.user.create({
      data: { email: input.email, name: input.name, role: input.role, passwordHash },
      select: adminSelect,
    });
    return toAdminUserDto(row);
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw conflict("EMAIL_TAKEN", "Email is already in use");
    }
    throw err;
  }
}

export async function updateUser(actor: Actor, id: string, input: AdminUpdateUserInput): Promise<AdminUserDto> {
  assertAdmin(actor);
  const passwordHash = input.password !== undefined ? await hashPassword(input.password) : undefined;
  return prisma.$transaction(async (tx) => {
    const target = await tx.user.findUnique({ where: { id }, select: adminSelect });
    if (!target) throw notFound("User not found");

    const demoting = input.role !== undefined && input.role !== "ADMIN" && target.role === "ADMIN";
    const deactivating = input.isActive === false && target.isActive;
    if (id === actor.id && ((input.role !== undefined && input.role !== "ADMIN") || input.isActive === false)) {
      throw conflict("SELF_CHANGE", "You cannot demote or deactivate yourself");
    }
    if (target.role === "ADMIN" && target.isActive && (demoting || deactivating)) {
      const activeAdmins = await tx.user.count({ where: { role: "ADMIN", isActive: true } });
      if (activeAdmins <= 1) throw conflict("LAST_ADMIN", "At least one active admin is required");
    }

    const row = await tx.user.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.role !== undefined ? { role: input.role } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
        ...(passwordHash ? { passwordHash } : {}),
      },
      select: adminSelect,
    });
    return toAdminUserDto(row);
  });
}
