"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { api, errorMessage } from "@/components/api/client";
import { commentsKey, useComments, useUsers } from "@/components/api/hooks";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CommentDto } from "@/modules/comments/dto";
import type { TaskDto, TaskStatus } from "@/modules/tasks/dto";
import { COLUMNS } from "./task-utils";

const selectCls =
  "h-8 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-3 focus-visible:ring-ring/50";

export function TaskDialog({
  task,
  onClose,
  onMove,
}: {
  task: TaskDto | null;
  onClose: () => void;
  onMove: (id: string, status: TaskStatus) => void;
}) {
  return (
    <Dialog open={!!task} onOpenChange={(o) => !o && onClose()}>
      {task && (
        <DialogContent data-testid="task-dialog" className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <TaskForm key={task.id} task={task} onClose={onClose} onMove={onMove} />
        </DialogContent>
      )}
    </Dialog>
  );
}

function TaskForm({
  task,
  onClose,
  onMove,
}: {
  task: TaskDto;
  onClose: () => void;
  onMove: (id: string, status: TaskStatus) => void;
}) {
  const qc = useQueryClient();
  const users = useUsers();
  const [title, setTitle] = useState(task.title);
  const [description, setDescription] = useState(task.description);
  const [due, setDue] = useState(task.dueDate ?? "");
  const [assignee, setAssignee] = useState(task.assignee?.id ?? "");
  const [titleError, setTitleError] = useState<string | null>(null);

  // Skip while a move is in flight: its own onSettled refetches, and an earlier refetch could undo it.
  const refresh = () =>
    qc.isMutating({ mutationKey: ["moveTask"] }) === 0 ? qc.invalidateQueries({ queryKey: ["tasks"] }) : undefined;

  const save = useMutation({
    mutationFn: (body: Record<string, unknown>) => api.patch<TaskDto>(`/api/tasks/${task.id}`, body),
    onSuccess: () => {
      toast.success("Task saved");
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: refresh,
  });

  const archive = useMutation({
    mutationFn: (kind: "archive" | "restore") => api.post<TaskDto>(`/api/tasks/${task.id}/${kind}`, {}),
    onSuccess: (_d, kind) => {
      toast.success(kind === "archive" ? "Task archived" : "Task restored");
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: refresh,
  });

  function onSave(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) {
      setTitleError("Title is required");
      return;
    }
    if (t.length > 200) {
      setTitleError("Title is too long");
      return;
    }
    setTitleError(null);
    const body: Record<string, unknown> = {};
    if (t !== task.title) body.title = t;
    if (description !== task.description) body.description = description;
    if (due !== (task.dueDate ?? "")) body.dueDate = due || null;
    if (assignee !== (task.assignee?.id ?? "")) body.assigneeId = assignee || null;
    if (Object.keys(body).length === 0) {
      onClose();
      return;
    }
    save.mutate(body);
  }

  const options = users.data ?? [];
  const orphan = task.assignee && !options.some((u) => u.id === task.assignee!.id) ? task.assignee : null;
  const archived = !!task.archivedAt;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Task</DialogTitle>
      </DialogHeader>
      <form onSubmit={onSave} className="space-y-3" noValidate>
        <div className="space-y-1">
          <Label htmlFor="task-title">Title</Label>
          <Input
            id="task-title"
            data-testid="task-title-input"
            value={title}
            maxLength={200}
            aria-invalid={!!titleError}
            onChange={(e) => setTitle(e.target.value)}
          />
          {titleError && (
            <p role="alert" data-testid="task-title-error" className="text-xs text-red-600">
              {titleError}
            </p>
          )}
        </div>
        <div className="space-y-1">
          <Label htmlFor="task-desc">Description</Label>
          <Textarea
            id="task-desc"
            data-testid="task-description-input"
            rows={4}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1">
            <Label htmlFor="task-due">Due date</Label>
            <Input
              id="task-due"
              type="date"
              data-testid="task-due-input"
              value={due}
              onChange={(e) => setDue(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="task-assignee">Assignee</Label>
            <select
              id="task-assignee"
              data-testid="task-assignee-select"
              className={selectCls}
              value={assignee}
              disabled={users.isLoading}
              onChange={(e) => setAssignee(e.target.value)}
            >
              <option value="">Unassigned</option>
              {orphan && (
                <option value={orphan.id} disabled>
                  {orphan.name} (inactive)
                </option>
              )}
              {options.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
            {users.isError && <p className="text-xs text-red-600">Could not load users</p>}
          </div>
        </div>
        <div className="space-y-1">
          <Label htmlFor="task-status">Status</Label>
          <select
            id="task-status"
            data-testid="task-status-select"
            className={selectCls}
            value={task.status}
            disabled={archived}
            onChange={(e) => onMove(task.id, e.target.value as TaskStatus)}
          >
            {COLUMNS.map((c) => (
              <option key={c.status} value={c.status}>
                {c.status}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" data-testid="task-save-button" disabled={save.isPending}>
            {save.isPending ? "Saving…" : "Save"}
          </Button>
          {archived ? (
            <Button
              type="button"
              variant="outline"
              data-testid="restore-button"
              disabled={archive.isPending}
              onClick={() => archive.mutate("restore")}
            >
              Restore
            </Button>
          ) : (
            <Button
              type="button"
              variant="destructive"
              data-testid="archive-button"
              disabled={archive.isPending}
              onClick={() => archive.mutate("archive")}
            >
              Archive
            </Button>
          )}
        </div>
      </form>
      <Comments taskId={task.id} />
    </>
  );
}

function Comments({ taskId }: { taskId: string }) {
  const qc = useQueryClient();
  const q = useComments(taskId);
  const [body, setBody] = useState("");
  const add = useMutation({
    mutationFn: (b: string) => api.post<CommentDto>(`/api/tasks/${taskId}/comments`, { body: b }),
    onSuccess: () => setBody(""),
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => {
      qc.invalidateQueries({ queryKey: commentsKey(taskId) });
      qc.invalidateQueries({ queryKey: ["tasks"] });
    },
  });

  return (
    <div className="space-y-2 border-t pt-3">
      <h3 className="text-sm font-semibold">Comments</h3>
      {q.isLoading && <p className="text-xs text-muted-foreground">Loading comments…</p>}
      {q.isError && <p className="text-xs text-red-600">{errorMessage(q.error)}</p>}
      {q.data && q.data.length === 0 && <p className="text-xs text-muted-foreground">No comments yet.</p>}
      <ul className="space-y-2">
        {q.data?.map((c) => (
          <li key={c.id} data-testid="comment-item" className="rounded-lg bg-muted/50 p-2 text-sm">
            <div className="text-xs text-muted-foreground">
              {c.author.name} · {new Date(c.createdAt).toLocaleString()}
            </div>
            <div className="break-words whitespace-pre-wrap">{c.body}</div>
          </li>
        ))}
      </ul>
      <Textarea
        data-testid="comment-input"
        aria-label="New comment"
        rows={2}
        maxLength={2000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="Write a comment…"
      />
      <Button
        type="button"
        variant="outline"
        data-testid="comment-submit"
        disabled={add.isPending || !body.trim()}
        onClick={() => add.mutate(body.trim())}
      >
        {add.isPending ? "Posting…" : "Comment"}
      </Button>
    </div>
  );
}
