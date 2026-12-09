# Flowboard API contract (FROZEN at stage 2)

Source of truth for backend, frontend and e2e. Types live in `src/modules/<m>/{schemas,dto}.ts` (main session owns
them). Change this file only through the main session.

## Conventions

- Base path `/api`. JSON only. Success: `{"data": <DTO>}` (204 has no body). Error:
  `{"error": {"code": "<CODE>", "message": "<human text>", "details?": <any>}}`.
- Status codes used: 200, 201, 204, 400, 401, 403, 404, 409 (500 `INTERNAL_ERROR` only for unexpected bugs).
- Auth: httpOnly cookie `fb_session` (jose HS256 JWT, 7 days, `SameSite=Lax`, `Secure` only if `COOKIE_SECURE=true`).
  Every handler calls `getAuthContext()` (`src/lib/session.ts`), which re-reads user, role and `isActive` from the DB.
  No/invalid cookie or inactive user → **401 `UNAUTHORIZED`**.
- Mutations (POST/PATCH): `readJson(req, schema)` / `assertMutationRequest(req)` from `src/lib/http.ts`:
  - `Origin` (if sent) must match the host, `Sec-Fetch-Site` (if sent) must be `same-origin`/`none` → else **403 `FORBIDDEN_ORIGIN`**.
  - `Content-Type: application/json` required → else **400 `INVALID_CONTENT_TYPE`**. Body-less actions send `{}`.
  - Malformed JSON → **400 `INVALID_JSON`**. Zod `.strict()` schemas: unknown fields or bad values →
    **400 `VALIDATION_ERROR`** with `details: [{path, message}]`.
- Handler shape (no business logic in handlers):
  ```ts
  export const POST = route<{ id: string }>(async (req, { params }) => {
    const { user } = await getAuthContext();
    const input = await readJson(req, someSchema);
    return ok(await service.doThing(user, params.id, input));
  });
  ```
  Next 16: the `route()` helper already awaits `ctx.params`. Services throw `AppError` (`src/lib/errors.ts`); `route()`
  maps it to the error shape. All authorization is in services via `src/lib/permissions.ts`.
- Dates: `dueDate` is date-only `"YYYY-MM-DD"` (stored as UTC midnight). "Overdue" = `dueDate` < the viewer's local
  today and status ≠ DONE — computed in the browser. Timestamps are ISO 8601 strings.
- IDs are opaque strings (cuid; seed tasks use `seed-task-NN`). Unknown id → **404 `NOT_FOUND`**.
- Concurrency: last write wins. No real-time sync.

## Roles and permissions

| Action | MEMBER | ADMIN |
|---|---|---|
| View board, create task, edit any task, move any task, comment | yes | yes |
| Archive / restore a task | only if creator or assignee (else 403 `FORBIDDEN`) | yes |
| `/api/admin/*` | 403 `FORBIDDEN` | yes |

## DTOs (`src/modules/*/dto.ts`)

```ts
type Role = "ADMIN" | "MEMBER";
type TaskStatus = "BACKLOG" | "TODO" | "IN_PROGRESS" | "DONE";
AuthUserDto   { id, email, name, role }
AdminUserDto  { id, email, name, role, isActive, createdAt, updatedAt }   // never passwordHash
UserOptionDto { id, name }
TaskUserRefDto{ id, name, isActive }
TaskDto       { id, title, description, status, position, assignee: TaskUserRefDto|null, creator: TaskUserRefDto,
                dueDate: "YYYY-MM-DD"|null, archivedAt: string|null, commentCount, createdAt, updatedAt }
CommentDto    { id, taskId, body, author: { id, name }, createdAt }
```
Mappers: `toAuthUserDto`, `toAdminUserDto`, `toUserOptionDto`, `toTaskDto` (expects `assignee`, `creator` selected with
`{id,name,isActive}` and `_count: { comments }`), `toCommentDto` (expects `author {id,name}`), `toDateOnly`, `fromDateOnly`.

## Endpoints

### Auth (main session, done)

| Method & path | Request schema | Response | Codes | Who |
|---|---|---|---|---|
| POST `/api/auth/login` | `loginSchema` `{email, password}` | 200 `AuthUserDto` + sets cookie | 400 `INVALID_CONTENT_TYPE`/`INVALID_JSON`, 401 `INVALID_CREDENTIALS` (same generic message for unknown email, wrong password, inactive user, malformed body), 403 `FORBIDDEN_ORIGIN` | anyone |
| POST `/api/auth/logout` | `{}` | 204, clears cookie | 400, 403 `FORBIDDEN_ORIGIN` | anyone |
| GET `/api/auth/me` | — | 200 `AuthUserDto` | 401 | signed-in active user |

### Tasks (backend-engineer: `src/modules/tasks/service.ts`, `src/app/api/tasks/**`)

| Method & path | Request schema | Response | Codes | Who |
|---|---|---|---|---|
| GET `/api/tasks?archived=&assigneeId=&q=` | `listTasksQuerySchema` (`archived` `"true"`/`"false"`, default false; `assigneeId` optional; `q` optional, case-insensitive match on title or description) | 200 `TaskDto[]` ordered by `status` (BACKLOG, TODO, IN_PROGRESS, DONE) then `position` asc, then `id` (stable tiebreaker). `archived=false` → only `archivedAt = null`; `true` → only archived (ordered by `archivedAt` desc, then `id`) | 400, 401 | member, admin |
| POST `/api/tasks` | `createTaskSchema` `{title, description?, status? = BACKLOG, assigneeId? (null), dueDate? (null)}` | 201 `TaskDto`, placed at the **end** of its column (last position + 1024, or 1024 if empty); `creatorId` = caller | 400 `VALIDATION_ERROR`, 400 `ASSIGNEE_NOT_FOUND`, 409 `INACTIVE_ASSIGNEE`, 401, 403 `FORBIDDEN_ORIGIN` | member, admin |
| GET `/api/tasks/:id` | — | 200 `TaskDto` (archived tasks too) | 401, 404 | member, admin |
| PATCH `/api/tasks/:id` | `updateTaskSchema` `{title?, description?, assigneeId? (null = unassign), dueDate? (null = clear)}`, ≥1 field. **No status/position** (use move) | 200 `TaskDto` | 400, 400 `ASSIGNEE_NOT_FOUND`, 409 `INACTIVE_ASSIGNEE`, 409 `TASK_ARCHIVED` (editing an archived task), 401, 404 | member, admin |
| POST `/api/tasks/:id/move` | `moveTaskSchema` `{status, beforeId?, afterId?}` | 200 `TaskDto` | 400 `INVALID_NEIGHBOUR`, 400 `VALIDATION_ERROR`, 409 `TASK_ARCHIVED`, 401, 404 | member, admin |
| POST `/api/tasks/:id/archive` | `emptyBodySchema` `{}` | 200 `TaskDto` (`archivedAt` set) | 409 `TASK_ARCHIVED` (already archived), 403 `FORBIDDEN`, 401, 404 | creator, assignee, admin |
| POST `/api/tasks/:id/restore` | `emptyBodySchema` `{}` | 200 `TaskDto` (`archivedAt` null, moved to the **end** of its column) | 409 `TASK_NOT_ARCHIVED`, 403 `FORBIDDEN`, 401, 404 | creator, assignee, admin |

**Move algorithm** (one `prisma.$transaction`):
- `beforeId` = the task that ends up directly **above** the moved task; `afterId` = the task directly **below** it.
  Both omitted/null → end of the target column. Only `beforeId` → directly below it (next = its current successor).
  Only `afterId` → directly above it (prev = its current predecessor).
- Each given neighbour must exist, be in the target `status`, not be archived and not be the moved task itself; with
  both given, `before.position < after.position` — otherwise **400 `INVALID_NEIGHBOUR`**. Moving an archived task → 409 `TASK_ARCHIVED`.
- Position: end of column = last + 1024 (1024 if empty); otherwise midpoint `floor((prev + next) / 2)` where
  prev = 0 when inserting at the top.
  If no integer gap is left (`next - prev < 2`), renumber the target column (excluding the moved task) to
  1024, 2048, … in the **same transaction**, then recompute.
- Positions are only meaningful inside one column (`status`) among non-archived tasks.

**Assignee rules** (create and PATCH): `assigneeId` must be an existing user (else 400 `ASSIGNEE_NOT_FOUND`) that is
active (else **409 `INACTIVE_ASSIGNEE`**). Keeping an already-assigned inactive user on an unrelated PATCH is allowed
(only a *change* of `assigneeId` is validated).

### Comments (backend-engineer: `src/modules/comments/service.ts`, `src/app/api/tasks/[id]/comments/route.ts`)

| Method & path | Request schema | Response | Codes | Who |
|---|---|---|---|---|
| GET `/api/tasks/:id/comments` | — | 200 `CommentDto[]` oldest first | 401, 404 | member, admin |
| POST `/api/tasks/:id/comments` | `createCommentSchema` `{body}` (trimmed, 1–2000) | 201 `CommentDto` (author = caller) | 400, 401, 404 | member, admin |

No comment editing or deletion (non-goal).

### Users (backend-engineer: `src/modules/users/service.ts`, `src/app/api/users/**`, `src/app/api/admin/**`)

| Method & path | Request schema | Response | Codes | Who |
|---|---|---|---|---|
| GET `/api/users` | — | 200 `UserOptionDto[]` — **active** users only, ordered by name | 401 | member, admin |
| GET `/api/admin/users` | — | 200 `AdminUserDto[]` (all users, ordered by createdAt) | 401, 403 | admin |

| POST `/api/admin/users` | `adminCreateUserSchema` `{email, name, password (≥8), role? = MEMBER}` | 201 `AdminUserDto` (bcryptjs hash, cost 10) | 400, 409 `EMAIL_TAKEN`, 401, 403 | admin |
| PATCH `/api/admin/users/:id` | `adminUpdateUserSchema` `{name?, role?, isActive?, password?}`, ≥1 field | 200 `AdminUserDto` | 400, 404, 401, 403, **409 `SELF_CHANGE`** (admin demotes or deactivates **themselves**), **409 `LAST_ADMIN`** (change would leave zero active admins) | admin |

All `/api/admin/*` handlers check admin access (`assertAdminAccess`) **before** parsing the body, so a member always gets
403 (security review F2).

Users are never deleted (FKs are `Restrict`). Deactivated users: login rejected (generic 401), every request with an
existing cookie → 401, not listed in `GET /api/users`, cannot be newly assigned (409). Their existing tasks keep them as
assignee and show an "inactive" badge (`TaskUserRefDto.isActive=false`).

## Error codes

`VALIDATION_ERROR`, `INVALID_JSON`, `INVALID_CONTENT_TYPE`, `PAYLOAD_TOO_LARGE` (body > 64 KB, added after security review), `INVALID_NEIGHBOUR`, `ASSIGNEE_NOT_FOUND` (400) ·
`UNAUTHORIZED`, `INVALID_CREDENTIALS` (401) · `FORBIDDEN`, `FORBIDDEN_ORIGIN` (403) · `NOT_FOUND` (404) ·
`EMAIL_TAKEN`, `LAST_ADMIN`, `SELF_CHANGE`, `INACTIVE_ASSIGNEE`, `TASK_ARCHIVED`, `TASK_NOT_ARCHIVED` (409).

## Pages

| Path | Guard | Owner |
|---|---|---|
| `/login` | if signed in → redirect `/board` | main (form), frontend may restyle `src/app/(auth)/**` keeping test ids |
| `/board` | middleware (JWT) + `(dashboard)/layout.tsx` (`getCurrentUser()` DB check) → else `/login` | frontend |
| `/admin` | same + `role !== "ADMIN"` → redirect `/board` | frontend |
| `/` | redirect `/board` | main |

Server Components only check auth and pass `user` (`AuthUserDto`) to client components. All board data via TanStack
Query + the HTTP API (fetch with `Content-Type: application/json`, credentials same-origin). Providers
(`QueryClientProvider`, sonner `Toaster`) are already mounted in `src/app/layout.tsx`.

## UI test-id contract (`data-testid`)

| Test id | Element |
|---|---|
| `login-email`, `login-password`, `login-submit` | login form inputs and submit button (done) |
| `login-error` | login error message (done) |
| `column-<STATUS>` | each board column container, e.g. `column-IN_PROGRESS` |
| `quick-add-<STATUS>` | quick-add title input in each column (Enter creates the task) |
| `task-card-<id>` | each task card (focusable; Space/Enter = keyboard drag via dnd-kit; click opens the dialog) |
| `task-dialog` | the task dialog root |
| `task-title-input`, `task-description-input`, `task-due-input` | dialog fields (`task-due-input` is `<input type="date">`) |
| `task-status-select` | Status control in the dialog. **Native `<select>`** so e2e can `selectOption('IN_PROGRESS')`; change calls move to the end of that column |
| `task-assignee-select` | Assignee control. **Native `<select>`**, option value = user id, `""` = unassigned |
| `task-save-button` | saves title/description/due date/assignee (PATCH) |
| `comment-input`, `comment-submit` | new comment textarea and its submit button |
| `comment-item` | each rendered comment |
| `archive-button`, `restore-button` | in the dialog (restore also on archived-view rows) |
| `archived-toggle` | switches the board between active and archived view |
| `archived-row-<id>` | each row of the archived view (has its own `restore-button`) — added at integration |
| `new-task-button` | opens the dialog to create a task (optional; quick-add is enough) |
| `search-input` | board search box; debounced (~250 ms), filters by title/description via `GET /api/tasks?q=` — added in the final polish |
| `filter-my-tasks` | "My tasks" toggle (`aria-pressed`), shows only tasks assigned to the current user via `?assigneeId=` — added in the final polish. While any filter is active, drag and drop is disabled (the shown list is not the full column); the dialog's Status select still moves tasks |
| `user-menu`, `logout-button` | header |
| `admin-link` | header link to `/admin` (only rendered for admins) |
| `admin-users-table` | users table root |
| `user-row-<id>` | each user row |
| `user-role-select-<id>` | **native `<select>`** with `ADMIN`/`MEMBER` |
| `user-active-toggle-<id>` | button or checkbox toggling `isActive` (`aria-pressed`/`checked` reflects state) |
| `create-user-email`, `create-user-name`, `create-user-password`, `create-user-role`, `create-user-submit` | create-user form |

## Seed (test data only, `prisma/seed.ts`)

| Email | Password | Role | Active |
|---|---|---|---|
| admin@flowboard.test | admin1234 | ADMIN | yes |
| mila@flowboard.test | member1234 | MEMBER | yes |
| tom@flowboard.test | member1234 | MEMBER | yes |
| olga@flowboard.test | member1234 | MEMBER | **no** |

12 tasks `seed-task-01`…`seed-task-12` across all columns (3 overdue, one archived: `seed-task-12`; `seed-task-08` is
assigned to inactive Olga), 4 comments.

## Runs

- `npm run quickstart` → http://localhost:3000 (`PORT=3001 npm run quickstart` to change).
- `npm run test:unit` → Vitest on `prisma/test.db` (recreated per run, files serial; helpers in `tests/unit/helpers.ts`).
- `npm run test:e2e` → installs Chromium, `next build`, Playwright. webServer: `node scripts/e2e-server.mjs`
  (fresh `prisma/e2e.db`, migrate, seed, `next start -p 3100`). baseURL `http://localhost:3100`.
