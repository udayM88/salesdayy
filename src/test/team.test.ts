import { describe, expect, it } from "vitest";
import { isPreviewHost } from "@/lib/preview-host";
import { canInviteRole, inviteSchema, isCompanyEmail, passwordSchema } from "@/lib/team";

describe("team invitations", () => {
  it("normalizes the email and accepts both CRM roles", () => {
    const base = { fullName: "Asha Rao", title: "Sales Executive" };
    const bdr = inviteSchema.parse({ ...base, email: " ASHA@THESALESBRIDGE.COM ", role: "bdr" });
    const admin = inviteSchema.parse({ ...base, email: "admin@thesalesbridge.com", role: "admin" });
    expect(bdr.email).toBe("asha@thesalesbridge.com");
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

describe("company access", () => {
  it("requires the exact work-email domain", () => {
    expect(isCompanyEmail(" UDAY@THESALESBRIDGE.COM ")).toBe(true);
    expect(isCompanyEmail("uday@sub.thesalesbridge.com")).toBe(false);
    expect(isCompanyEmail("uday@thesalesbridge.com.attacker.test")).toBe(false);
    expect(isCompanyEmail("uday@other.com")).toBe(false);
  });
  it("rejects external invitations", () => {
    expect(
      inviteSchema.safeParse({
        fullName: "Asha Rao",
        email: "asha@example.com",
        title: "Sales Executive",
        role: "bdr",
      }).success,
    ).toBe(false);
  });
  it("lets only the super admin invite additional admins, with owner bootstrap", () => {
    expect(canInviteRole(true, "admin@thesalesbridge.com", "admin")).toBe(true);
    expect(canInviteRole(false, "admin@thesalesbridge.com", "admin")).toBe(false);
    expect(canInviteRole(false, "bdr@thesalesbridge.com", "bdr")).toBe(true);
    expect(canInviteRole(false, "uday@thesalesbridge.com", "admin")).toBe(true);
  });
});

describe("preview demo presentation", () => {
  it("keeps demo controls off public hosts", () => {
    expect(isPreviewHost("localhost")).toBe(true);
    expect(isPreviewHost("id-preview--project.lovable.app")).toBe(true);
    expect(isPreviewHost("id-preview-6--project.lovable.app")).toBe(true);
    expect(isPreviewHost("preview-a1b2--project.lovable.app")).toBe(true);
    expect(isPreviewHost("salesbridge.lovable.app")).toBe(false);
    expect(isPreviewHost("thesalesbridge.com")).toBe(false);
    expect(isPreviewHost("id-preview--project.lovable.app.attacker.test")).toBe(false);
  });
});
