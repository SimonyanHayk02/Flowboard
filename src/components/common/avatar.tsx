import { cn } from "@/lib/utils";
import { avatarColor, initials } from "@/components/board/task-utils";

export function Avatar({
  id,
  name,
  inactive = false,
  size = "md",
  className,
}: {
  id: string;
  name: string;
  inactive?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  return (
    <span
      aria-hidden
      title={name}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-white ring-2 ring-white select-none",
        size === "sm" && "size-6 text-[10px]",
        size === "md" && "size-7 text-[11px]",
        size === "lg" && "size-9 text-xs",
        inactive ? "bg-slate-300 text-slate-600" : avatarColor(id),
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
