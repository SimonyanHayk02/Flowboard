import { z } from "zod";

/** POST /api/tasks/:id/comments */
export const createCommentSchema = z
  .object({
    body: z.string().trim().min(1, "Comment cannot be empty").max(2000),
  })
  .strict();
export type CreateCommentInput = z.infer<typeof createCommentSchema>;
