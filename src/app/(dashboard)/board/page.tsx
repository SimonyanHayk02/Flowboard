import { redirect } from "next/navigation";
import { BoardClient } from "@/components/board/board";
import { getCurrentUser } from "@/lib/session";

export default async function BoardPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <BoardClient user={user} />;
}
