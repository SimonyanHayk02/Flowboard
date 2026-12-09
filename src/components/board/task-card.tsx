"use client";

import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { AlignLeft, CalendarDays, MessageSquare } from "lucide-react";
import { Avatar } from "@/components/common/avatar";
import { cn } from "@/lib/utils";
import type { TaskDto } from "@/modules/tasks/dto";
import { formatDue, isDueSoon, isOverdue } from "./task-utils";

export function TaskCardView({ task, className }: { task: TaskDto; className?: string }) {
  const overdue = isOverdue(task.dueDate, task.status);
  const soon = isDueSoon(task.dueDate, task.status);
  const done = task.status === "DONE";
  const hasMeta = !!task.dueDate || task.commentCount > 0 || !!task.description.trim() || !!task.assignee;

  return (
    <div
      className={cn(
        "rounded-lg border border-slate-200 bg-white p-3 text-sm shadow-xs transition-[box-shadow,border-color] group-hover:border-slate-300 group-hover:shadow-md",
        overdue && "border-l-4 border-l-red-500",
        className,
      )}
    >
      <div className={cn("leading-snug font-medium break-words text-slate-800", done && "text-slate-500 line-through decoration-slate-300")}>
        {task.title}
      </div>
      {hasMeta && (
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-xs text-slate-500">
          {task.dueDate && (
            <span
              data-testid="due-badge"
              data-overdue={overdue ? "true" : "false"}
              title={`${overdue ? "Overdue" : "Due"} ${task.dueDate}`}
              className={cn(
                "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium",
                overdue
                  ? "bg-red-100 text-red-700"
                  : soon
                    ? "bg-amber-100 text-amber-800"
                    : done
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-slate-100 text-slate-600",
              )}
            >
              <CalendarDays className="size-3.5" aria-hidden />
              {overdue ? "Overdue · " : <span className="sr-only">Due </span>}
              {formatDue(task.dueDate)}
            </span>
          )}
          {task.description.trim() && (
            <span title="Has a description" className="inline-flex items-center">
              <AlignLeft className="size-3.5" aria-hidden />
              <span className="sr-only">Has a description</span>
            </span>
          )}
          {task.commentCount > 0 && (
            <span className="inline-flex items-center gap-1" title={`${task.commentCount} comments`}>
              <MessageSquare className="size-3.5" aria-hidden />
              <span className="tabular-nums">{task.commentCount}</span>
              <span className="sr-only">comments</span>
            </span>
          )}
          {task.assignee && (
            <span className="ml-auto flex items-center gap-1.5">
              {!task.assignee.isActive && (
                <span className="rounded border border-slate-300 px-1 text-[10px] font-medium text-slate-500 uppercase">inactive</span>
              )}
              <span aria-label={`Assignee ${task.assignee.name}`} role="img">
                <Avatar id={task.assignee.id} name={task.assignee.name} inactive={!task.assignee.isActive} size="sm" />
              </span>
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function SortableTaskCard({
  task,
  onOpen,
  disabled = false,
}: {
  task: TaskDto;
  onOpen: (id: string) => void;
  disabled?: boolean;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id, disabled });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      data-testid={`task-card-${task.id}`}
      className={cn(
        "group touch-manipulation rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-primary",
        disabled ? "cursor-pointer" : "cursor-grab active:cursor-grabbing",
        isDragging && "opacity-40",
      )}
      onClick={() => {
        if (!isDragging) onOpen(task.id);
      }}
      {...attributes}
      {...listeners}
    >
      <TaskCardView task={task} />
    </div>
  );
}
