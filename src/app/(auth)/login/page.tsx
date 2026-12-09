import { LayoutGrid } from "lucide-react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";
import type { DemoAccount } from "@/modules/auth/dto";
import { LoginForm } from "./login-form";

// Seeded test accounts only (prisma/seed.ts); shown when SHOW_DEMO_ACCOUNTS=true.
const DEMO_ACCOUNTS: DemoAccount[] = [
  { label: "Admin", email: "admin@flowboard.test", password: "admin1234" },
  { label: "Member", email: "mila@flowboard.test", password: "member1234" },
  { label: "Member", email: "tom@flowboard.test", password: "member1234" },
];

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/board");
  const demo = process.env.SHOW_DEMO_ACCOUNTS === "true" ? DEMO_ACCOUNTS : [];
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-[400px]">
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <span className="flex size-11 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
            <LayoutGrid className="size-5" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Welcome to Flowboard</h1>
            <p className="mt-1 text-sm text-muted-foreground">Sign in to see your team board</p>
          </div>
        </div>
        <div className="rounded-xl border border-border bg-card p-6 shadow-sm sm:p-8">
          <LoginForm demoAccounts={demo} />
        </div>
        <p className="mt-6 text-center text-xs text-muted-foreground">
          No account yet? Ask your team admin to create one.
        </p>
      </div>
    </main>
  );
}
