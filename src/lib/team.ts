import { z } from "zod";

export const COMPANY_DOMAIN = "thesalesbridge.com";
export const SUPER_ADMIN_EMAIL = "uday@thesalesbridge.com";

export function isCompanyEmail(email: string): boolean {
  const parts = email.trim().toLowerCase().split("@");
  return parts.length === 2 && parts[0] !== "" && parts[1] === COMPANY_DOMAIN;
}

export function canInviteRole(isSuperAdmin: boolean, email: string, role: string): boolean {
  return role === "bdr" || isSuperAdmin || email === SUPER_ADMIN_EMAIL;
}

export const inviteSchema = z.object({
  fullName: z.string().trim().min(2, "Enter the user's full name").max(100),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid work email").max(320))
    .refine(isCompanyEmail, "Use a @thesalesbridge.com work email"),
  title: z.string().trim().min(2, "Enter a job title").max(120),
  role: z.enum(["admin", "bdr"]),
});

export const passwordSchema = z
  .string()
  .min(10, "Use at least 10 characters")
  .max(72, "Use no more than 72 characters");

export const memberAccessSchema = z.object({
  userId: z.uuid(),
  status: z.enum(["active", "suspended", "deleted"]),
  reassignTo: z.string().default(""),
});

export type InviteInput = z.infer<typeof inviteSchema>;
export type MemberAccessInput = z.infer<typeof memberAccessSchema>;
