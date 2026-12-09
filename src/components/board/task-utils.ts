import type { TaskStatus } from "@/modules/tasks/dto";

export const COLUMNS: { status: TaskStatus; label: string }[] = [
  { status: "BACKLOG", label: "Backlog" },
  { status: "TODO", label: "To do" },
  { status: "IN_PROGRESS", label: "In progress" },
  { status: "DONE", label: "Done" },
];

export function localToday(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function isOverdue(dueDate: string | null, status: TaskStatus): boolean {
  return !!dueDate && status !== "DONE" && dueDate < localToday();
}

export function initials(name: string): string {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((s) => s[0]!.toUpperCase())
      .join("") || "?"
  );
}

/** Visual identity of each column (dot, header accent, status chip). Order matches COLUMNS. */
export const STATUS_STYLE: Record<TaskStatus, { dot: string; chip: string; bar: string }> = {
  BACKLOG: { dot: "bg-slate-400", chip: "bg-slate-100 text-slate-700", bar: "bg-slate-400" },
  TODO: { dot: "bg-sky-500", chip: "bg-sky-100 text-sky-800", bar: "bg-sky-500" },
  IN_PROGRESS: { dot: "bg-amber-500", chip: "bg-amber-100 text-amber-800", bar: "bg-amber-500" },
  DONE: { dot: "bg-emerald-500", chip: "bg-emerald-100 text-emerald-800", bar: "bg-emerald-500" },
};

export function statusLabel(status: TaskStatus): string {
  return COLUMNS.find((c) => c.status === status)?.label ?? status;
}

const AVATAR_COLORS = [
  "bg-violet-500",
  "bg-sky-600",
  "bg-emerald-600",
  "bg-amber-600",
  "bg-rose-500",
  "bg-teal-600",
  "bg-indigo-500",
  "bg-fuchsia-600",
];

/** Stable per-user avatar color, derived from the user id. */
export function avatarColor(id: string): string {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[h % AVATAR_COLORS.length]!;
}

/** "YYYY-MM-DD" → "Dec 12" (adds the year when it is not the current one). Date-only, so formatted in UTC. */
export function formatDue(dueDate: string): string {
  const d = new Date(`${dueDate}T00:00:00Z`);
  const sameYear = dueDate.slice(0, 4) === localToday().slice(0, 4);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    ...(sameYear ? {} : { year: "numeric" }),
    timeZone: "UTC",
  });
}

/** Due soon = today or tomorrow in the viewer's local date (and not done). */
export function isDueSoon(dueDate: string | null, status: TaskStatus): boolean {
  if (!dueDate || status === "DONE") return false;
  const t = new Date();
  t.setDate(t.getDate() + 1);
  const p = (n: number) => String(n).padStart(2, "0");
  const tomorrow = `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}`;
  return dueDate >= localToday() && dueDate <= tomorrow;
}
