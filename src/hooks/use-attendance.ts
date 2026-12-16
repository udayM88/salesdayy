import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { AgentStatus, Break, Shift } from "@/lib/crm";

export type Attendance = { shift: Shift | null; breaks: Array<Break>; openBreak: Break | null };

async function setStatus(userId: string, status: AgentStatus): Promise<void> {
  await supabase
    .from("profiles")
    .update({ status, status_since: new Date().toISOString() })
    .eq("id", userId);
}

export type AttendanceControls = {
  attendance: Attendance;
  loading: boolean;
  clockIn: () => void;
  clockOut: () => void;
  startBreak: (kind: "lunch" | "rest") => void;
  endBreak: () => void;
  pending: boolean;
};

export function useAttendance(userId: string | null): AttendanceControls {
  const qc = useQueryClient();
  const key = ["attendance", userId];
  const query = useQuery({
    queryKey: key,
    enabled: userId !== null,
    queryFn: async (): Promise<Attendance> => {
      if (userId === null) {
        return { shift: null, breaks: [], openBreak: null };
      }
      const { data: shift } = await supabase
        .from("shifts")
        .select("*")
        .eq("user_id", userId)
        .is("clock_out", null)
        .order("clock_in", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (shift === null) {
        return { shift: null, breaks: [], openBreak: null };
      }
      const { data: breaks } = await supabase
        .from("breaks")
        .select("*")
        .eq("shift_id", shift.id)
        .order("started_at");
      const list = breaks ?? [];
      return { shift, breaks: list, openBreak: list.find((b) => b.ended_at === null) ?? null };
    },
  });
  const attendance = query.data ?? { shift: null, breaks: [], openBreak: null };

  const mutation = useMutation({
    mutationFn: async (
      action:
        | { type: "in" }
        | { type: "out" }
        | { type: "break"; kind: "lunch" | "rest" }
        | { type: "endBreak" },
    ) => {
      if (userId === null) {
        throw new Error("Not signed in");
      }
      const now = new Date().toISOString();
      if (action.type === "in") {
        const { error } = await supabase.from("shifts").insert({ user_id: userId });
        if (error !== null) {
          throw error;
        }
        await setStatus(userId, "available");
      } else if (action.type === "out") {
        if (attendance.shift === null) {
          return;
        }
        if (attendance.openBreak !== null) {
          await supabase.from("breaks").update({ ended_at: now }).eq("id", attendance.openBreak.id);
        }
        const { error } = await supabase
          .from("shifts")
          .update({ clock_out: now })
          .eq("id", attendance.shift.id);
        if (error !== null) {
          throw error;
        }
        await setStatus(userId, "offline");
      } else if (action.type === "break") {
        if (attendance.shift === null) {
          return;
        }
        const { error } = await supabase
          .from("breaks")
          .insert({ shift_id: attendance.shift.id, user_id: userId, kind: action.kind });
        if (error !== null) {
          throw error;
        }
        await setStatus(userId, "on_break");
      } else {
        if (attendance.openBreak === null) {
          return;
        }
        await supabase.from("breaks").update({ ended_at: now }).eq("id", attendance.openBreak.id);
        await setStatus(userId, "available");
      }
    },
    onSettled: async () => {
      await qc.invalidateQueries({ queryKey: key });
      await qc.invalidateQueries({ queryKey: ["me"] });
      await qc.invalidateQueries({ queryKey: ["team"] });
      await qc.invalidateQueries({ queryKey: ["shift-metrics"] });
    },
  });

  return {
    attendance,
    loading: query.isPending,
    pending: mutation.isPending,
    clockIn: () => {
      mutation.mutate({ type: "in" });
    },
    clockOut: () => {
      mutation.mutate({ type: "out" });
    },
    startBreak: (kind) => {
      mutation.mutate({ type: "break", kind });
    },
    endBreak: () => {
      mutation.mutate({ type: "endBreak" });
    },
  };
}

export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now());
    }, intervalMs);
    return () => {
      window.clearInterval(id);
    };
  }, [intervalMs]);
  return now;
}
