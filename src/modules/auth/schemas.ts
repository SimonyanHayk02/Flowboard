import { z } from "zod";

/** POST /api/auth/login. Kept loose on format so every failure returns the same generic 401. */
export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().min(1).max(254),
    password: z.string().min(1).max(200),
  })
  .strict();
export type LoginInput = z.infer<typeof loginSchema>;
