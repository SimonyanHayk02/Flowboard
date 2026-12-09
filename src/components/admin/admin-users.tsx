"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { UserPlus } from "lucide-react";
import { AppHeader } from "@/components/app-header";
import { Avatar } from "@/components/common/avatar";
import { api, errorMessage } from "@/components/api/client";
import { adminUsersKey, useAdminUsers } from "@/components/api/hooks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import type { AdminUserDto, AuthUserDto, Role } from "@/modules/users/dto";

const selectCls =
  "h-8 rounded-md border border-input bg-white px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60";

function usePatchUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & Partial<{ role: Role; isActive: boolean; password: string }>) =>
      api.patch<AdminUserDto>(`/api/admin/users/${id}`, body),
    onSuccess: () => toast.success("User updated"),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: adminUsersKey }),
  });
}

function UserRow({ u }: { u: AdminUserDto }) {
  const patch = usePatchUser();
  const [pwOpen, setPwOpen] = useState(false);
  const [pw, setPw] = useState("");
  return (
    <tr data-testid={`user-row-${u.id}`} className={cn("border-b align-middle last:border-0 hover:bg-slate-50/70", !u.isActive && "bg-slate-50/60")}>
      <td className="px-4 py-3">
        <div className="flex items-center gap-3">
          <Avatar id={u.id} name={u.name} inactive={!u.isActive} size="lg" />
          <div className="min-w-0">
            <div className={cn("font-medium", !u.isActive && "text-slate-500")}>{u.name}</div>
            <div className="text-xs break-all text-muted-foreground">{u.email}</div>
          </div>
        </div>
      </td>
      <td className="px-4 py-3">
        <select
          data-testid={`user-role-select-${u.id}`}
          aria-label={`Role for ${u.name}`}
          className={selectCls}
          value={u.role}
          disabled={patch.isPending}
          onChange={(e) => patch.mutate({ id: u.id, role: e.target.value as Role })}
        >
          <option value="ADMIN">ADMIN</option>
          <option value="MEMBER">MEMBER</option>
        </select>
      </td>
      <td className="px-4 py-3">
        <button
          type="button"
          data-testid={`user-active-toggle-${u.id}`}
          aria-pressed={u.isActive}
          aria-label={`${u.name} is ${u.isActive ? "active" : "inactive"}; click to ${u.isActive ? "deactivate" : "activate"}`}
          disabled={patch.isPending}
          onClick={() => patch.mutate({ id: u.id, isActive: !u.isActive })}
          className={cn(
            "inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-60",
            u.isActive
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
              : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100",
          )}
        >
          <span className={cn("size-1.5 rounded-full", u.isActive ? "bg-emerald-500" : "bg-slate-400")} aria-hidden />
          {u.isActive ? "Active" : "Inactive"}
        </button>
      </td>
      <td className="px-4 py-3">
        {pwOpen ? (
          <form
            className="flex flex-wrap gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (pw.length < 8) {
                toast.error("Password must be at least 8 characters");
                return;
              }
              patch.mutate(
                { id: u.id, password: pw },
                {
                  onSuccess: () => {
                    setPw("");
                    setPwOpen(false);
                  },
                },
              );
            }}
          >
            <Input
              type="password"
              autoComplete="new-password"
              aria-label={`New password for ${u.name}`}
              data-testid={`user-password-input-${u.id}`}
              className="w-36"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
            />
            <Button type="submit" size="sm" data-testid={`user-password-save-${u.id}`} disabled={patch.isPending}>
              Save
            </Button>
          </form>
        ) : (
          <Button variant="outline" size="sm" data-testid={`user-password-button-${u.id}`} onClick={() => setPwOpen(true)}>
            Set password
          </Button>
        )}
      </td>
    </tr>
  );
}

function CreateUserForm() {
  const qc = useQueryClient();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>("MEMBER");
  const [error, setError] = useState<string | null>(null);

  const create = useMutation({
    mutationFn: () => api.post<AdminUserDto>("/api/admin/users", { email: email.trim(), name: name.trim(), password, role }),
    onSuccess: () => {
      toast.success("User created");
      setEmail("");
      setName("");
      setPassword("");
      setRole("MEMBER");
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => qc.invalidateQueries({ queryKey: adminUsersKey }),
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!email.trim() || !name.trim()) return setError("Email and name are required");
    if (password.length < 8) return setError("Password must be at least 8 characters");
    setError(null);
    create.mutate();
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-3 rounded-xl border bg-white p-4 shadow-xs sm:grid-cols-2 lg:grid-cols-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold sm:col-span-2 lg:col-span-5">
        <UserPlus className="size-4 text-primary" aria-hidden />
        Add a user
      </h2>
      <div className="space-y-1">
        <Label htmlFor="cu-email">Email</Label>
        <Input id="cu-email" type="email" data-testid="create-user-email" value={email} onChange={(e) => setEmail(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="cu-name">Name</Label>
        <Input id="cu-name" data-testid="create-user-name" value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="space-y-1">
        <Label htmlFor="cu-pw">Password</Label>
        <Input
          id="cu-pw"
          type="password"
          autoComplete="new-password"
          data-testid="create-user-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <div className="space-y-1">
        <Label htmlFor="cu-role">Role</Label>
        <select
          id="cu-role"
          data-testid="create-user-role"
          className={`${selectCls} w-full`}
          value={role}
          onChange={(e) => setRole(e.target.value as Role)}
        >
          <option value="MEMBER">MEMBER</option>
          <option value="ADMIN">ADMIN</option>
        </select>
      </div>
      <div className="flex items-end">
        <Button type="submit" className="w-full" data-testid="create-user-submit" disabled={create.isPending}>
          {create.isPending ? "Creating…" : "Create user"}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-600 sm:col-span-2 lg:col-span-5">
          {error}
        </p>
      )}
    </form>
  );
}

export function AdminUsers({ user }: { user: AuthUserDto }) {
  const q = useAdminUsers();
  return (
    <div className="min-h-screen">
      <AppHeader user={user} section="admin" />
      <main className="mx-auto max-w-5xl space-y-4 px-3 py-4 sm:px-5">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Users</h1>
          <p className="text-sm text-muted-foreground">
            {q.data
              ? `${q.data.length} users · ${q.data.filter((u) => u.isActive).length} active · ${q.data.filter((u) => u.role === "ADMIN").length} admins`
              : "Manage who can sign in and what they can do."}
          </p>
        </div>
        <CreateUserForm />
        {q.isLoading && <p className="text-sm text-muted-foreground">Loading users…</p>}
        {q.isError && <p className="text-sm text-red-600">{errorMessage(q.error)}</p>}
        {q.data && (
          <div className="overflow-x-auto rounded-xl border bg-white shadow-xs">
            <table data-testid="admin-users-table" className="w-full text-sm">
              <thead>
                <tr className="border-b bg-slate-50 text-left text-xs font-semibold tracking-wide text-slate-500 uppercase">
                  <th className="px-4 py-2.5">User</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Password</th>
                </tr>
              </thead>
              <tbody>
                {q.data.map((u) => (
                  <UserRow key={u.id} u={u} />
                ))}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </div>
  );
}
