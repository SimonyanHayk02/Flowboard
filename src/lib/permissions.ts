/**
 * All authorization rules live here and are called from services (never from handlers or components).
 * Pure functions: they take the actor (from getAuthContext) and the relevant record fields.
 */
import { forbidden } from "@/lib/errors";
import type { Role } from "@/modules/users/dto";

export interface Actor {
  id: string;
  role: Role;
}

export const isAdmin = (actor: Actor): boolean => actor.role === "ADMIN";

/** /api/admin/*: admins only (403 otherwise). */
export function assertAdmin(actor: Actor): void {
  if (!isAdmin(actor)) throw forbidden("Admin access required");
}

/** Members and admins may view the board, create, edit, move tasks and comment. */
export function assertCanUseBoard(actor: Actor): void {
  if (actor.role !== "ADMIN" && actor.role !== "MEMBER") throw forbidden();
}

/** Archive/restore: the task's creator, its assignee, or an admin. */
export function canArchiveTask(actor: Actor, task: { creatorId: string; assigneeId: string | null }): boolean {
  return isAdmin(actor) || task.creatorId === actor.id || task.assigneeId === actor.id;
}

export function assertCanArchiveTask(actor: Actor, task: { creatorId: string; assigneeId: string | null }): void {
  if (!canArchiveTask(actor, task)) {
    throw forbidden("Only the task's creator, its assignee or an admin can archive or restore it");
  }
}
