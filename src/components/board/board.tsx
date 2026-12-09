"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCorners,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Archive, Hand, LayoutGrid, RotateCw, Search, UserRound, X } from "lucide-react";
import { AppHeader, NavTab } from "@/components/app-header";
import { api, errorMessage } from "@/components/api/client";
import { tasksKey, useFilteredTasks, useTasks } from "@/components/api/hooks";
import { Button } from "@/components/ui/button";
import type { TaskDto, TaskStatus } from "@/modules/tasks/dto";
import type { AuthUserDto } from "@/modules/users/dto";
import { ArchivedList } from "./archived-list";
import { BoardColumn } from "./board-column";
import { TaskCardView } from "./task-card";
import { TaskDialog } from "./task-dialog";
import { COLUMNS, isDueSoon, isOverdue } from "./task-utils";

const ORDER = COLUMNS.map((c) => c.status);

interface MoveVars {
  id: string;
  status: TaskStatus;
  beforeId?: string;
  afterId?: string;
}

/** Pure optimistic reorder: keeps array order per column (server returns tasks sorted). */
function applyMove(tasks: TaskDto[], v: MoveVars): TaskDto[] {
  const moved = tasks.find((t) => t.id === v.id);
  if (!moved) return tasks;
  const rest = tasks.filter((t) => t.id !== v.id);
  const next: TaskDto = { ...moved, status: v.status };
  let idx = rest.length;
  if (v.afterId && rest.some((t) => t.id === v.afterId)) {
    idx = rest.findIndex((t) => t.id === v.afterId);
  } else if (v.beforeId && rest.some((t) => t.id === v.beforeId)) {
    idx = rest.findIndex((t) => t.id === v.beforeId) + 1;
  }
  rest.splice(idx, 0, next);
  // Array.prototype.sort is stable: groups by column, keeps in-column order.
  return rest.sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status));
}

export function BoardClient({ user }: { user: AuthUserDto }) {
  const qc = useQueryClient();
  const [archivedView, setArchivedView] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const tasksQ = useTasks(false);
  const tasks = useMemo(() => tasksQ.data ?? [], [tasksQ.data]);

  // Filters: "My tasks" (?assigneeId=me) and a debounced title/description search (?q=), both server-side.
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setQ(search.trim()), 250);
    return () => clearTimeout(t);
  }, [search]);
  const filtering = mine || q !== "";
  const filteredQ = useFilteredTasks({ assigneeId: mine ? user.id : undefined, q: q || undefined }, filtering);
  const shown = useMemo(() => (filtering ? (filteredQ.data ?? []) : tasks), [filtering, filteredQ.data, tasks]);
  function clearFilters() {
    setMine(false);
    setSearch("");
    setQ("");
  }

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const byStatus = useMemo(() => {
    const m: Record<TaskStatus, TaskDto[]> = { BACKLOG: [], TODO: [], IN_PROGRESS: [], DONE: [] };
    for (const t of tasks) m[t.status].push(t);
    return m;
  }, [tasks]);

  const move = useMutation({
    mutationKey: ["moveTask"],
    mutationFn: ({ id, ...body }: MoveVars) => api.post<TaskDto>(`/api/tasks/${id}/move`, body),
    onMutate: async (v) => {
      await qc.cancelQueries({ queryKey: tasksKey(false) });
      const prev = qc.getQueryData<TaskDto[]>(tasksKey(false));
      if (prev) qc.setQueryData<TaskDto[]>(tasksKey(false), applyMove(prev, v));
      return { prev };
    },
    onError: (e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(tasksKey(false), ctx.prev);
      toast.error(errorMessage(e));
    },
    // Refetch only after the last in-flight move settles, so a stale response cannot undo an optimistic move.
    onSettled: () => {
      if (qc.isMutating({ mutationKey: ["moveTask"] }) <= 1) return qc.invalidateQueries({ queryKey: ["tasks"] });
    },
  });

  async function quickAdd(status: TaskStatus, title: string): Promise<boolean> {
    try {
      await api.post<TaskDto>("/api/tasks", { title, status });
      await qc.invalidateQueries({ queryKey: ["tasks"] });
      return true;
    } catch (e) {
      toast.error(errorMessage(e));
      return false;
    }
  }

  function onDragEnd(ev: DragEndEvent) {
    setActiveId(null);
    const { active, over } = ev;
    if (!over || active.id === over.id) return;
    const id = String(active.id);
    const overId = String(over.id);
    const activeTask = tasks.find((t) => t.id === id);
    if (!activeTask) return;

    const overIsColumn = ORDER.includes(overId as TaskStatus);
    const overTask = overIsColumn ? undefined : tasks.find((t) => t.id === overId);
    if (!overIsColumn && !overTask) return;
    const status = overIsColumn ? (overId as TaskStatus) : overTask!.status;

    const list = byStatus[status].filter((t) => t.id !== id);
    let beforeId: string | undefined;
    let afterId: string | undefined;
    if (overIsColumn) {
      beforeId = list[list.length - 1]?.id;
    } else {
      const i = list.findIndex((t) => t.id === overId);
      const origIdx = byStatus[status].findIndex((t) => t.id === id);
      const overIdx = byStatus[status].findIndex((t) => t.id === overId);
      const below = activeTask.status === status && origIdx >= 0 && origIdx < overIdx;
      if (below) {
        beforeId = list[i]?.id;
        afterId = list[i + 1]?.id;
      } else {
        beforeId = list[i - 1]?.id;
        afterId = list[i]?.id;
      }
    }
    move.mutate({ id, status, beforeId, afterId });
  }

  const stats = useMemo(
    () => ({
      total: tasks.length,
      overdue: tasks.filter((t) => isOverdue(t.dueDate, t.status)).length,
      soon: tasks.filter((t) => isDueSoon(t.dueDate, t.status)).length,
      done: tasks.filter((t) => t.status === "DONE").length,
    }),
    [tasks],
  );

  const shownByStatus = useMemo(() => {
    const m: Record<TaskStatus, TaskDto[]> = { BACKLOG: [], TODO: [], IN_PROGRESS: [], DONE: [] };
    for (const t of shown) m[t.status].push(t);
    return m;
  }, [shown]);

  const openTask = openId
    ? (tasks.find((t) => t.id === openId) ?? filteredQ.data?.find((t) => t.id === openId) ?? null)
    : null;
  const activeTask = activeId ? tasks.find((t) => t.id === activeId) : undefined;

  return (
    <div className="flex h-dvh flex-col">
      <AppHeader user={user} section="board">
        <NavTab active={!archivedView} onClick={() => setArchivedView(false)}>
          <LayoutGrid className="size-4" aria-hidden />
          Board
        </NavTab>
        <NavTab
          active={archivedView}
          data-testid="archived-toggle"
          aria-pressed={archivedView}
          onClick={() => setArchivedView((v) => !v)}
        >
          <Archive className="size-4" aria-hidden />
          Archived
        </NavTab>
      </AppHeader>
      {archivedView ? (
        <ArchivedList />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3 px-3 pt-4 pb-2 sm:px-5">
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Team board</h1>
              <p className="text-sm text-muted-foreground">Drag cards between columns, or open one to edit it.</p>
            </div>
            {!tasksQ.isLoading && !tasksQ.isError && (
              <dl className="flex flex-wrap gap-2 text-xs">
                <Stat label="Open tasks" value={stats.total - stats.done} />
                <Stat label="Done" value={stats.done} tone="good" />
                <Stat label="Due soon" value={stats.soon} tone={stats.soon ? "warn" : undefined} />
                <Stat label="Overdue" value={stats.overdue} tone={stats.overdue ? "bad" : undefined} />
              </dl>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 px-3 pb-2 sm:px-5">
            <label className="relative w-full sm:w-72">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <input
                type="search"
                data-testid="search-input"
                aria-label="Search tasks by title or description"
                placeholder="Search tasks"
                value={search}
                maxLength={200}
                onChange={(e) => setSearch(e.target.value)}
                className="h-9 w-full rounded-md border border-input bg-card pr-3 pl-8 text-sm outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
              />
            </label>
            <button
              type="button"
              data-testid="filter-my-tasks"
              aria-pressed={mine}
              onClick={() => setMine((v) => !v)}
              className={`inline-flex h-9 items-center gap-1.5 rounded-md border px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/30 ${
                mine ? "border-brand/40 bg-brand-soft text-brand-text" : "border-input bg-card text-foreground hover:bg-secondary"
              }`}
            >
              <UserRound className="size-4" aria-hidden />
              My tasks
            </button>
            {filtering && (
              <>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="inline-flex h-9 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="size-4" aria-hidden />
                  Clear
                </button>
                <p role="status" className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Hand className="size-3.5" aria-hidden />
                  {filteredQ.isFetching ? "Filtering…" : `${shown.length} matching`} · drag and drop is off while
                  filtering; use a task&apos;s Status field to move it
                </p>
              </>
            )}
          </div>
          {tasksQ.isLoading ? (
            <BoardSkeleton />
          ) : tasksQ.isError ? (
            <div className="m-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm sm:m-5">
              <p className="font-medium text-red-700">Could not load the board</p>
              <p className="mt-1 text-red-700/80">{errorMessage(tasksQ.error)}</p>
              <Button className="mt-3" variant="outline" onClick={() => tasksQ.refetch()}>
                <RotateCw className="size-4" aria-hidden /> Retry
              </Button>
            </div>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCorners}
              onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
              onDragEnd={onDragEnd}
              onDragCancel={() => setActiveId(null)}
            >
              <main className="flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto px-3 pt-2 pb-4 sm:px-5 lg:snap-none">
                {COLUMNS.map((c) => (
                  <BoardColumn
                    key={c.status}
                    status={c.status}
                    label={c.label}
                    tasks={shownByStatus[c.status]}
                    dragDisabled={filtering}
                    onOpen={setOpenId}
                    onQuickAdd={quickAdd}
                  />
                ))}
              </main>
              <DragOverlay>
                {activeTask ? <TaskCardView task={activeTask} className="rotate-2 shadow-xl ring-2 ring-primary/30" /> : null}
              </DragOverlay>
            </DndContext>
          )}
        </>
      )}
      <TaskDialog
        task={openTask}
        onClose={() => setOpenId(null)}
        onMove={(id, status) => move.mutate({ id, status })}
      />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: "good" | "warn" | "bad" }) {
  const cls =
    tone === "bad"
      ? "border-red-200 bg-red-50 text-red-700"
      : tone === "warn"
        ? "border-amber-200 bg-amber-50 text-amber-800"
        : tone === "good"
          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
          : "border-border bg-card text-foreground";
  return (
    <div className={`flex items-baseline gap-1.5 rounded-md border px-2.5 py-1.5 ${cls}`}>
      <dd className="text-sm font-semibold tabular-nums">{value}</dd>
      <dt className="opacity-80">{label}</dt>
    </div>
  );
}

function BoardSkeleton() {
  return (
    <div className="flex flex-1 gap-3 overflow-hidden px-3 pt-2 pb-4 sm:px-5" aria-busy="true" aria-label="Loading board">
      {COLUMNS.map((c) => (
        <div key={c.status} className="w-[85vw] shrink-0 space-y-2 rounded-xl bg-slate-200/50 p-3 sm:w-72 lg:w-auto lg:flex-1">
          <div className="h-4 w-24 animate-pulse rounded bg-slate-300/70" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-16 animate-pulse rounded-lg bg-white/80" />
          ))}
        </div>
      ))}
    </div>
  );
}
