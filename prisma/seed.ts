/**
 * Idempotent seed (game-studio test data). Safe to run repeatedly: users are upserted by email,
 * tasks and comments by fixed ids. All accounts are @flowboard.test with test passwords.
 */
import { PrismaClient, type Role, type TaskStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

const DAY = 24 * 60 * 60 * 1000;
function dateOnly(offsetDays: number): Date {
  const now = new Date();
  const utcMidnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return new Date(utcMidnight + offsetDays * DAY);
}

const USERS: { ref: string; email: string; name: string; role: Role; isActive: boolean; password: string }[] = [
  { ref: "admin", email: "admin@flowboard.test", name: "Alex Admin", role: "ADMIN", isActive: true, password: "admin1234" },
  { ref: "mila", email: "mila@flowboard.test", name: "Mila Designer", role: "MEMBER", isActive: true, password: "member1234" },
  { ref: "tom", email: "tom@flowboard.test", name: "Tom Developer", role: "MEMBER", isActive: true, password: "member1234" },
  { ref: "olga", email: "olga@flowboard.test", name: "Olga Former", role: "MEMBER", isActive: false, password: "member1234" },
];

type TaskSeed = {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  assignee: string | null;
  creator: string;
  due: number | null; // days from today (negative = overdue)
  archived?: boolean;
};

const TASKS: TaskSeed[] = [
  { id: "seed-task-01", title: "Balance fuel consumption on level 3", description: "Players run out of fuel before the last checkpoint. Tune the burn rate and pickup spawn.", status: "IN_PROGRESS", assignee: "mila", creator: "admin", due: -2 },
  { id: "seed-task-02", title: "Fix crash on Android 12 after ad", description: "Crash when returning from a rewarded ad on Android 12. Repro on Pixel 5.", status: "TODO", assignee: "tom", creator: "mila", due: -1 },
  { id: "seed-task-03", title: "Localize store page (RU/EN)", description: "Title, short and full description, 5 screenshots captions.", status: "BACKLOG", assignee: "mila", creator: "admin", due: 10 },
  { id: "seed-task-04", title: "Prepare build for TestFlight", description: "Bump build number, update release notes, upload via Transporter.", status: "TODO", assignee: "tom", creator: "admin", due: 3 },
  { id: "seed-task-05", title: "Profile frame drops on low-end devices", description: "Capture a GPU trace on a low-end device in the forest biome.", status: "IN_PROGRESS", assignee: "tom", creator: "tom", due: 5 },
  { id: "seed-task-06", title: "Design new daily reward calendar", description: "7-day streak with a premium item on day 7.", status: "BACKLOG", assignee: null, creator: "mila", due: null },
  { id: "seed-task-07", title: "Add haptics to the boost button", description: "", status: "BACKLOG", assignee: null, creator: "tom", due: null },
  { id: "seed-task-08", title: "Record gameplay trailer footage", description: "30 seconds, 1080p, no UI.", status: "TODO", assignee: "olga", creator: "admin", due: -5 },
  { id: "seed-task-09", title: "Set up crash reporting dashboard", description: "Group by app version and device model.", status: "DONE", assignee: "tom", creator: "admin", due: -7 },
  { id: "seed-task-10", title: "Write patch notes for v1.4", description: "", status: "DONE", assignee: "mila", creator: "mila", due: -3 },
  { id: "seed-task-11", title: "Review level 5 enemy placement", description: "Playtesters say the second wave is unfair.", status: "BACKLOG", assignee: "mila", creator: "tom", due: 14 },
  { id: "seed-task-12", title: "Old prototype: jetpack controls", description: "Superseded by the boost mechanic.", status: "DONE", assignee: "tom", creator: "admin", due: null, archived: true },
];

const COMMENTS = [
  { id: "seed-comment-01", task: "seed-task-01", author: "tom", body: "Burn rate 0.8 feels better in my last run." },
  { id: "seed-comment-02", task: "seed-task-01", author: "mila", body: "Agreed, also moving one fuel pickup closer to the bridge." },
  { id: "seed-comment-03", task: "seed-task-02", author: "admin", body: "This blocks the 1.4 release, please prioritise." },
  { id: "seed-comment-04", task: "seed-task-05", author: "tom", body: "Shadows are the main cost; trying a cheaper cascade setup." },
];

async function main() {
  const ids: Record<string, string> = {};
  for (const u of USERS) {
    const passwordHash = await bcrypt.hash(u.password, 10);
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: { email: u.email, name: u.name, role: u.role, isActive: u.isActive, passwordHash },
    });
    ids[u.ref] = user.id;
  }

  const perColumn: Record<string, number> = {};
  for (const t of TASKS) {
    const index = (perColumn[t.status] = (perColumn[t.status] ?? 0) + 1);
    await prisma.task.upsert({
      where: { id: t.id },
      update: {},
      create: {
        id: t.id,
        title: t.title,
        description: t.description,
        status: t.status,
        position: index * 1024,
        assigneeId: t.assignee ? ids[t.assignee] : null,
        creatorId: ids[t.creator],
        dueDate: t.due === null ? null : dateOnly(t.due),
        archivedAt: t.archived ? new Date() : null,
      },
    });
  }

  for (const c of COMMENTS) {
    await prisma.comment.upsert({
      where: { id: c.id },
      update: {},
      create: { id: c.id, taskId: c.task, authorId: ids[c.author], body: c.body },
    });
  }

  const [users, tasks, comments] = await Promise.all([prisma.user.count(), prisma.task.count(), prisma.comment.count()]);
  console.log(`Seed done: ${users} users, ${tasks} tasks, ${comments} comments`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
