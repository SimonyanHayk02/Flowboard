"use client";

import { useDroppable } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { Plus } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import type { TaskDto, TaskStatus } from "@/modules/tasks/dto";
import { SortableTaskCard } from "./task-card";
import { STATUS_STYLE } from "./task-utils";

export function BoardColumn({
  status,
  label,
  tasks,
  dragDisabled = false,
  onOpen,
  onQuickAdd,
}: {
  status: TaskStatus;
  label: string;
  tasks: TaskDto[];
  /** True while a filter is active: the shown list is not the full column, so drag positions would be wrong. */
  dragDisabled?: boolean;
  onOpen: (id: string) => void;
  onQuickAdd: (status: TaskStatus, title: string) => Promise<boolean>;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const style = STATUS_STYLE[status];

  return (
    <section
      data-testid={`column-${status}`}
      aria-label={`${label} column`}
      className={cn(
        "flex max-h-full w-[85vw] shrink-0 snap-start flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-slate-100/80 transition-colors sm:w-72 lg:w-auto lg:min-w-0 lg:flex-1",
        isOver && "border-primary/40 bg-primary/5",
      )}
    >
      <div className={cn("h-1 shrink-0", style.bar)} aria-hidden />
      <h2 className="flex items-center gap-2 px-3 pt-2.5 pb-2 text-[13px] font-semibold tracking-wide text-slate-700 uppercase">
        <span className={cn("size-2 rounded-full", style.dot)} aria-hidden />
        {label}
        <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 tabular-nums shadow-xs">
          {tasks.length}
        </span>
      </h2>

      <div
        ref={setNodeRef}
        className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2"
      >
        <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {tasks.map((t) => (
            <SortableTaskCard key={t.id} task={t} onOpen={onOpen} disabled={dragDisabled} />
          ))}
        </SortableContext>
        {tasks.length === 0 && (
          <div
            className={cn(
              "flex flex-1 items-center justify-center rounded-lg border-2 border-dashed border-slate-300/80 px-3 py-6 text-center text-xs text-slate-500",
              isOver && "border-primary/50 text-primary",
            )}
          >
            {dragDisabled ? "No matching tasks" : "Drop a card here"}
          </div>
        )}
      </div>

      <div className="shrink-0 px-2 pb-2">
        <label className="group flex items-center gap-1.5 rounded-lg px-2 text-sm text-slate-600 transition-colors focus-within:bg-white focus-within:shadow-sm focus-within:ring-2 focus-within:ring-primary/40 hover:bg-slate-200/70 focus-within:hover:bg-white">
          <Plus className="size-4 shrink-0" aria-hidden />
          <input
            placeholder="Add a task"
            aria-label={`Quick add to ${label}`}
            data-testid={`quick-add-${status}`}
            value={title}
            disabled={busy}
            maxLength={200}
            className="h-9 min-w-0 flex-1 bg-transparent outline-none placeholder:text-slate-500 disabled:opacity-60"
            onChange={(e) => setTitle(e.target.value)}
            onKeyDown={async (e) => {
              if (e.key === "Escape") {
                setTitle("");
                e.currentTarget.blur();
                return;
              }
              if (e.key !== "Enter" || e.nativeEvent.isComposing) return;
              e.preventDefault();
              const t = title.trim();
              if (!t) return;
              setBusy(true);
              const ok = await onQuickAdd(status, t);
              setBusy(false);
              if (ok) setTitle("");
            }}
          />
          {title.trim() && <kbd className="rounded border bg-slate-50 px-1 text-[10px] text-slate-500">Enter</kbd>}
        </label>
      </div>
    </section>
  );
}
