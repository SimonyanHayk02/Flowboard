/** Types + pure mappers only. No Prisma import. Client code uses `import type`. */
export type Role = "ADMIN" | "MEMBER";
export const ROLES: readonly Role[] = ["ADMIN", "MEMBER"] as const;

/** Signed-in user (GET /api/auth/me, POST /api/auth/login). */
export interface AuthUserDto {
  id: string;
  email: string;
  name: string;
  role: Role;
}

/** Admin users table row (GET/POST /api/admin/users, PATCH /api/admin/users/:id). Never contains passwordHash. */
export interface AdminUserDto {
  id: string;
  email: string;
  name: string;
  role: Role;
  isActive: boolean;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

/** Assignee picker option (GET /api/users — active users only). */
export interface UserOptionDto {
  id: string;
  name: string;
}

interface UserRow {
  id: string;
  email: string;
  name: string;
  role: Role;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export const toAuthUserDto = (u: Pick<UserRow, "id" | "email" | "name" | "role">): AuthUserDto => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
});

export const toAdminUserDto = (u: UserRow): AdminUserDto => ({
  id: u.id,
  email: u.email,
  name: u.name,
  role: u.role,
  isActive: u.isActive,
  createdAt: u.createdAt.toISOString(),
  updatedAt: u.updatedAt.toISOString(),
});

export const toUserOptionDto = (u: Pick<UserRow, "id" | "name">): UserOptionDto => ({ id: u.id, name: u.name });
