import { redirect } from "next/navigation";
import { AdminUsers } from "@/components/admin/admin-users";
import { getCurrentUser } from "@/lib/session";

export default async function AdminPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role !== "ADMIN") redirect("/board");
  return <AdminUsers user={user} />;
}
