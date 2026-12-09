"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Archive, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { api, errorMessage } from "@/components/api/client";
import { useTasks } from "@/components/api/hooks";
import { Avatar } from "@/components/common/avatar";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { TaskDto } from "@/modules/tasks/dto";
import { STATUS_STYLE, statusLabel } from "./task-utils";

function archivedOn(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

export function ArchivedList() {
  const q = useTasks(true);
  const qc = useQueryClient();
  const restore = useMutation({
    mutationFn: (id: string) => api.post<TaskDto>(`/api/tasks/${id}/restore`, {}),
    onSuccess: () => toast.success("Task restored to the board"),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: ["tasks"] }),
  });

  const tasks = q.data ?? [];
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 overflow-y-auto px-3 py-4 sm:px-5">
      <div className="mb-4">
        <h1 className="text-xl font-semibold tracking-tight">Archived tasks</h1>
        <p className="text-sm text-muted-foreground">Restored tasks go back to the end of their column.</p>
      </div>
      {q.isLoading ? (
        <div className="space-y-2" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-slate-200/70" />
          ))}
        </div>
      ) : q.isError ? (
        <p className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">{errorMessage(q.error)}</p>
      ) : tasks.length === 0 ? (
        <div className="flex flex-col items-center rounded-xl border-2 border-dashed border-slate-300 bg-white/60 px-6 py-12 text-center">
          <span className="mb-3 flex size-11 items-center justify-center rounded-full bg-slate-100 text-slate-500">
            <Archive className="size-5" aria-hidden />
          </span>
          <p className="font-medium">No archived tasks</p>
          <p className="mt-1 text-sm text-muted-foreground">Archive a task from its dialog to hide it from the board.</p>
        </div>
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-white shadow-xs">
          {tasks.map((t) => (
            <li key={t.id} data-testid={`archived-row-${t.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-slate-50">
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium text-slate-800">{t.title}</div>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <span className={cn("inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium", STATUS_STYLE[t.status].chip)}>
                    <span className={cn("size-1.5 rounded-full", STATUS_STYLE[t.status].dot)} aria-hidden />
                    {statusLabel(t.status)}
                  </span>
                  {t.archivedAt && <span>Archived {archivedOn(t.archivedAt)}</span>}
                </div>
              </div>
              {t.assignee && (
                <span aria-label={`Assignee ${t.assignee.name}`} role="img" className="hidden sm:inline-flex">
                  <Avatar id={t.assignee.id} name={t.assignee.name} inactive={!t.assignee.isActive} size="sm" />
                </span>
              )}
              <Button
                variant="outline"
                size="sm"
                data-testid="restore-button"
                disabled={restore.isPending && restore.variables === t.id}
                onClick={() => restore.mutate(t.id)}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                Restore
              </Button>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
