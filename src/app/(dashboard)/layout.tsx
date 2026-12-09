import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/session";

// Route guard: Server Components only check auth (DB re-check) and pass the user down.
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <>{children}</>;
}
