import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email({ message: "Invalid email" })).pipe(z.string().max(254));
export const passwordSchema = z.string().min(8, "Password must be at least 8 characters").max(200);
export const nameSchema = z.string().trim().min(1, "Name is required").max(100);
export const roleSchema = z.enum(["ADMIN", "MEMBER"]);

/** POST /api/admin/users */
export const adminCreateUserSchema = z
  .object({
    email: emailSchema,
    name: nameSchema,
    password: passwordSchema,
    role: roleSchema.default("MEMBER"),
  })
  .strict();
export type AdminCreateUserInput = z.infer<typeof adminCreateUserSchema>;

/** PATCH /api/admin/users/:id — at least one field. */
export const adminUpdateUserSchema = z
  .object({
    name: nameSchema.optional(),
    role: roleSchema.optional(),
    isActive: z.boolean().optional(),
    password: passwordSchema.optional(),
  })
  .strict()
  .refine((v) => Object.values(v).some((x) => x !== undefined), { message: "Provide at least one field" });
export type AdminUpdateUserInput = z.infer<typeof adminUpdateUserSchema>;
