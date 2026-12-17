import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { canInviteRole, inviteSchema, memberAccessSchema } from "@/lib/team";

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

export const setMemberAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(memberAccessSchema)
  .handler(async ({ data, context }): Promise<{ id: string; status: string }> => {
    const [{ data: isAdmin }, { data: isSuperAdmin }] = await Promise.all([
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" }),
      context.supabase.rpc("has_role", { _user_id: context.userId, _role: "super_admin" }),
    ]);
    if (isAdmin !== true) {
      throw new Error("Admin access is required.");
    }
    if (data.userId === context.userId) {
      throw new Error("You cannot change your own access.");
    }
    const [{ data: target, error: targetError }, { data: targetRoles, error: rolesError }] =
      await Promise.all([
        context.supabase
          .from("profiles")
          .select("id,full_name,access_status")
          .eq("id", data.userId)
          .maybeSingle(),
        context.supabase.from("user_roles").select("role").eq("user_id", data.userId),
      ]);
    if (targetError !== null || rolesError !== null || target === null) {
      throw new Error("The team member could not be found.");
    }
    if (targetRoles.some((item) => item.role === "super_admin")) {
      throw new Error("The designated super admin is protected.");
    }
    if (targetRoles.some((item) => item.role === "admin") && isSuperAdmin !== true) {
      throw new Error("Only the super admin can manage admins.");
    }
    if (target.access_status === "deleted") {
      throw new Error("A former user’s access cannot be changed.");
    }
    if (data.status === "active" && target.access_status !== "suspended") {
      throw new Error("Only a suspended user can be reactivated.");
    }
    if (data.status === "suspended" && target.access_status !== "active") {
      throw new Error("Only an active user can be suspended.");
    }
    let reassignedIds: Array<string> = [];
    if (data.status === "deleted") {
      if (data.reassignTo === "") {
        throw new Error("Choose what happens to the assigned contacts.");
      }
      if (data.reassignTo !== "unassigned") {
        const { data: recipient } = await context.supabase
          .from("profiles")
          .select("id")
          .eq("id", data.reassignTo)
          .eq("access_status", "active")
          .maybeSingle();
        const { data: recipientRole } = await context.supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", data.reassignTo)
          .eq("role", "bdr")
          .maybeSingle();
        if (recipient === null || recipientRole === null) {
          throw new Error("Choose an active BDR for reassignment.");
        }
      }
      const reassignment = await context.supabase
        .from("leads")
        .update({ assigned_to: data.reassignTo === "unassigned" ? null : data.reassignTo })
        .eq("assigned_to", data.userId)
        .select("id");
      if (reassignment.error !== null) {
        throw new Error("Contacts could not be reassigned. No access change was made.");
      }
      reassignedIds = reassignment.data.map((lead) => lead.id);
    }
    const updated = await context.supabase
      .from("profiles")
      .update({ access_status: data.status, status: "offline" })
      .eq("id", data.userId)
      .select("id")
      .single();
    if (updated.error !== null) {
      if (reassignedIds.length > 0) {
        await context.supabase
          .from("leads")
          .update({ assigned_to: data.userId })
          .in("id", reassignedIds);
      }
      throw new Error("Access could not be updated. Try again.");
    }
    return { id: data.userId, status: data.status };
  });
