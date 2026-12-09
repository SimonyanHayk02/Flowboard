/** Types + pure mappers only. No Prisma import. Client code uses `import type`. */
export type TaskStatus = "BACKLOG" | "TODO" | "IN_PROGRESS" | "DONE";
export const TASK_STATUSES: readonly TaskStatus[] = ["BACKLOG", "TODO", "IN_PROGRESS", "DONE"] as const;

export interface TaskUserRefDto {
  id: string;
  name: string;
  isActive: boolean;
}

export interface TaskDto {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  position: number;
  assignee: TaskUserRefDto | null;
  creator: TaskUserRefDto;
  dueDate: string | null; // "YYYY-MM-DD"
  archivedAt: string | null; // ISO 8601
  commentCount: number;
  createdAt: string; // ISO 8601
  updatedAt: string; // ISO 8601
}

interface UserRefRow {
  id: string;
  name: string;
  isActive: boolean;
}

export interface TaskRow {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  position: number;
  dueDate: Date | null;
  archivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  assignee: UserRefRow | null;
  creator: UserRefRow;
  _count?: { comments: number };
}

/** Date-only: UTC midnight Date → "YYYY-MM-DD". */
export const toDateOnly = (d: Date): string => d.toISOString().slice(0, 10);
/** "YYYY-MM-DD" → UTC midnight Date. */
export const fromDateOnly = (s: string): Date => new Date(`${s}T00:00:00.000Z`);

const ref = (u: UserRefRow): TaskUserRefDto => ({ id: u.id, name: u.name, isActive: u.isActive });

export const toTaskDto = (t: TaskRow): TaskDto => ({
  id: t.id,
  title: t.title,
  description: t.description,
  status: t.status,
  position: t.position,
  assignee: t.assignee ? ref(t.assignee) : null,
  creator: ref(t.creator),
  dueDate: t.dueDate ? toDateOnly(t.dueDate) : null,
  archivedAt: t.archivedAt ? t.archivedAt.toISOString() : null,
  commentCount: t._count?.comments ?? 0,
  createdAt: t.createdAt.toISOString(),
  updatedAt: t.updatedAt.toISOString(),
});
