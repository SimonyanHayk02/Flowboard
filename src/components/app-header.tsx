"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { LayoutGrid, LogOut, ShieldCheck } from "lucide-react";
import { useState, type ReactNode } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/components/api/client";
import { Avatar } from "@/components/common/avatar";
import { cn } from "@/lib/utils";
import type { AuthUserDto } from "@/modules/users/dto";

/** Tab-style navigation item used in the header (a link or a button). */
export function NavTab({
  active,
  children,
  className,
  ...props
}: { active?: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      className={cn(navTabCls(active), className)}
      aria-current={active ? "page" : undefined}
      {...props}
    >
      {children}
    </button>
  );
}

function navTabCls(active?: boolean) {
  return cn(
    "inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50",
    active ? "bg-brand-soft text-brand-text" : "text-muted-foreground hover:bg-secondary hover:text-foreground",
  );
}

export function AppHeader({
  user,
  section,
  children,
}: {
  user: AuthUserDto;
  /** Which top-level page is shown, to highlight the Admin tab. */
  section?: "board" | "admin";
  /** Extra nav tabs (the board passes Board / Archived). */
  children?: ReactNode;
}) {
  const router = useRouter();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      await api.post<void>("/api/auth/logout", {});
      qc.clear();
      router.replace("/login");
      router.refresh();
    } catch (e) {
      toast.error(errorMessage(e));
      setBusy(false);
    }
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card">
      <div className="flex h-14 items-center gap-2 px-3 sm:gap-4 sm:px-5">
        <Link href="/board" className="flex shrink-0 items-center gap-2 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
          <span className="flex size-8 items-center justify-center rounded-lg bg-brand text-white">
            <LayoutGrid className="size-4" aria-hidden />
          </span>
          <span className="hidden text-base font-semibold tracking-tight text-foreground sm:inline">Flowboard</span>
        </Link>

        <nav aria-label="Main" className="flex min-w-0 items-center gap-1 overflow-x-auto">
          {children}
          {user.role === "ADMIN" && (
            <Link
              href="/admin"
              data-testid="admin-link"
              aria-current={section === "admin" ? "page" : undefined}
              className={navTabCls(section === "admin")}
            >
              <ShieldCheck className="size-4" aria-hidden />
              Admin
            </Link>
          )}
        </nav>

        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <div data-testid="user-menu" className="flex items-center gap-2 rounded-full py-1 pr-1 pl-1 sm:pr-3">
            <Avatar id={user.id} name={user.name} />
            <span className="hidden flex-col leading-tight sm:flex">
              <span className="text-sm font-medium text-foreground">{user.name}</span>
              <span className="text-[11px] text-muted-foreground">{user.role === "ADMIN" ? "Admin" : "Member"}</span>
            </span>
          </div>
          <button
            type="button"
            onClick={logout}
            disabled={busy}
            data-testid="logout-button"
            aria-label="Log out"
            className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground transition-colors outline-none hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-60"
          >
            <LogOut className="size-4" aria-hidden />
            <span className="hidden sm:inline">Log out</span>
          </button>
        </div>
      </div>
    </header>
  );
}
