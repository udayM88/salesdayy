import { describe, expect, it } from "vitest";
import { inviteSchema, passwordSchema } from "@/lib/team";

describe("team invitations", () => {
  it("normalizes the email and accepts both CRM roles", () => {
    const base = { fullName: "Asha Rao", title: "Sales Executive" };
    const bdr = inviteSchema.parse({ ...base, email: " ASHA@EXAMPLE.COM ", role: "bdr" });
    const admin = inviteSchema.parse({ ...base, email: "admin@example.com", role: "admin" });
    expect(bdr.email).toBe("asha@example.com");
    expect(bdr.role).toBe("bdr");
    expect(admin.role).toBe("admin");
  });

  it("rejects unknown roles and incomplete account details", () => {
    expect(
      inviteSchema.safeParse({
        fullName: "A",
        email: "not-an-email",
        title: "",
        role: "owner",
      }).success,
    ).toBe(false);
  });

  it("requires a reasonable password length on the invitation page", () => {
    expect(passwordSchema.safeParse("short").success).toBe(false);
    expect(passwordSchema.safeParse("a-secure-password").success).toBe(true);
  });
});
