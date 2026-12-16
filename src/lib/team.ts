import { z } from "zod";

export const inviteSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the user's full name").max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid work email").max(320)),
  title: z.string().trim().min(2, "Enter a job title").max(120),
  role: z.enum(["admin", "bdr"]),
});

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(72, "Use no more than 72 characters");

export type InviteInput = z.infer<typeof inviteSchema>;
