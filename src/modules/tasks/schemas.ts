import { z } from "zod";

export const taskStatusSchema = z.enum(["BACKLOG", "TODO", "IN_PROGRESS", "DONE"]);

/** "YYYY-MM-DD", a real calendar date. */
export const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Expected YYYY-MM-DD")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00.000Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "Invalid date");

const idSchema = z.string().min(1).max(64);
export const titleSchema = z.string().trim().min(1, "Title is required").max(200);
export const descriptionSchema = z.string().max(5000);

/** POST /api/tasks — the server appends the task at the end of its column. */
export const createTaskSchema = z
  .object({
    title: titleSchema,
    description: descriptionSchema.default(""),
    status: taskStatusSchema.default("BACKLOG"),
    assigneeId: idSchema.nullable().default(null),
    dueDate: dateOnlySchema.nullable().default(null),
  })
  .strict();
export type CreateTaskInput = z.infer<typeof createTaskSchema>;

/** PATCH /api/tasks/:id — status/position change only via POST /api/tasks/:id/move. */
export const updateTaskSchema = z
  .object({
    title: titleSchema.optional(),
    description: descriptionSchema.optional(),
    assigneeId: idSchema.nullable().optional(),
    dueDate: dateOnlySchema.nullable().optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "Provide at least one field" });
export type UpdateTaskInput = z.infer<typeof updateTaskSchema>;

/**
 * POST /api/tasks/:id/move
 * beforeId = the task that ends up directly ABOVE the moved task; afterId = the task directly BELOW it.
 * Both omitted → end of the target column.
 */
export const moveTaskSchema = z
  .object({
    status: taskStatusSchema,
    beforeId: idSchema.nullable().optional(),
    afterId: idSchema.nullable().optional(),
  })
  .strict();
export type MoveTaskInput = z.infer<typeof moveTaskSchema>;

/** GET /api/tasks query. archived=true → only archived tasks; otherwise only active ones. */
export const listTasksQuerySchema = z
  .object({
    archived: z.enum(["true", "false"]).default("false").transform((v) => v === "true"),
    assigneeId: idSchema.optional(),
    q: z.string().trim().max(200).optional(),
  })
  .strict();
export type ListTasksQuery = z.infer<typeof listTasksQuerySchema>;

/** POST /api/tasks/:id/archive and /restore take an empty JSON object. */
export const emptyBodySchema = z.object({}).strict();
