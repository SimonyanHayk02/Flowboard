"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import type { CommentDto } from "@/modules/comments/dto";
import type { TaskDto } from "@/modules/tasks/dto";
import type { AdminUserDto, UserOptionDto } from "@/modules/users/dto";
import { api } from "./client";

export const tasksKey = (archived: boolean) => ["tasks", { archived }] as const;
export const commentsKey = (taskId: string) => ["comments", taskId] as const;
export const usersKey = ["users"] as const;
export const adminUsersKey = ["admin-users"] as const;

export const useTasks = (archived: boolean) =>
  useQuery({
    queryKey: tasksKey(archived),
    queryFn: () => api.get<TaskDto[]>(`/api/tasks?archived=${archived}`),
  });

export interface TaskFilter {
  assigneeId?: string;
  q?: string;
}

/** Active tasks filtered on the server (GET /api/tasks ?assigneeId= &q=). Same "tasks" key prefix, so every
 *  existing invalidation of ["tasks"] refreshes it too. */
export const useFilteredTasks = (filter: TaskFilter, enabled: boolean) =>
  useQuery({
    queryKey: ["tasks", { archived: false, ...filter }] as const,
    enabled,
    placeholderData: keepPreviousData,
    queryFn: () => {
      const p = new URLSearchParams({ archived: "false" });
      if (filter.assigneeId) p.set("assigneeId", filter.assigneeId);
      if (filter.q) p.set("q", filter.q);
      return api.get<TaskDto[]>(`/api/tasks?${p.toString()}`);
    },
  });

export const useUsers = () =>
  useQuery({ queryKey: usersKey, queryFn: () => api.get<UserOptionDto[]>("/api/users") });

export const useComments = (taskId: string) =>
  useQuery({
    queryKey: commentsKey(taskId),
    queryFn: () => api.get<CommentDto[]>(`/api/tasks/${taskId}/comments`),
  });

export const useAdminUsers = () =>
  useQuery({ queryKey: adminUsersKey, queryFn: () => api.get<AdminUserDto[]>("/api/admin/users") });
