import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canInviteRole, inviteSchema } from "@/lib/team";

export const inviteTeamMember = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(inviteSchema)
  .handler(async ({ data, context }): Promise<{ id: string; email: string }> => {
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (isAdmin !== true) {
      throw new Error("Admin access is required.");
    }
    const { data: isSuperAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "super_admin",
    });
    if (!canInviteRole(isSuperAdmin === true, data.email, data.role)) {
      throw new Error("Only the super admin can create other admins.");
    }
    const { data: existing } = await context.supabase
      .from("profiles")
      .select("id")
      .ilike("email", data.email)
      .maybeSingle();
    if (existing !== null) {
      throw new Error("A user with this email already exists.");
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const redirectTo = new URL("/reset-password", getRequest().url).toString();
    const { data: invited, error: inviteError } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      data.email,
      {
        data: { full_name: data.fullName, title: data.title },
        redirectTo,
      },
    );
    if (inviteError !== null) {
      throw new Error("The invitation could not be sent. Check the email and try again.");
    }

    const userId = invited.user.id;
    const profileResult = await supabaseAdmin
      .from("profiles")
      .update({ full_name: data.fullName, title: data.title, email: data.email })
      .eq("id", userId);
    const roleResult =
      data.role === "admin"
        ? await supabaseAdmin
            .from("user_roles")
            .update({ role: "admin" })
            .eq("user_id", userId)
            .eq("role", "bdr")
            .select("user_id")
            .maybeSingle()
        : null;
    if (
      profileResult.error !== null ||
      (roleResult !== null && (roleResult.error !== null || roleResult.data === null))
    ) {
      await supabaseAdmin.auth.admin.deleteUser(userId);
      throw new Error("The account setup could not finish. No invitation was kept; try again.");
    }
    return { id: userId, email: data.email };
  });
