import { useState } from 'react';
import type { JSX } from 'react';
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarClock } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useMe } from "@/hooks/use-auth";
import { indiaDate } from "@/lib/operations";

const DAYS = [
  { value: 1, label: "Mon" },
  { value: 2, label: "Tue" },
  { value: 3, label: "Wed" },
  { value: 4, label: "Thu" },
  { value: 5, label: "Fri" },
  { value: 6, label: "Sat" },
  { value: 0, label: "Sun" },
];

export function ShiftSchedule({ userId, name }: { userId: string; name: string }): JSX.Element {
  const { me } = useMe();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [days, setDays] = useState<Array<number>>([1, 2, 3, 4, 5]);
  const [start, setStart] = useState("09:00");
  const [end, setEnd] = useState("18:00");
  const [effective, setEffective] = useState(indiaDate());
  const [error, setError] = useState<string | null>(null);
  const schedules = useQuery({
    queryKey: ["member-schedule", userId],
    enabled: open,
    queryFn: async () => {
      const { data, error: readError } = await supabase
        .from("agent_shift_schedules")
        .select("*")
        .eq("user_id", userId)
        .order("effective_from", { ascending: false });
      if (readError !== null) {
        throw readError;
      }
      return data;
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      if (days.length === 0) {
        throw new Error("Select at least one working day.");
      }
      if (me === null || me === undefined) {
        throw new Error("Sign in again.");
      }
      const existing = schedules.data?.find((item) => item.effective_from === effective);
      const values = {
        workdays: days.toSorted((a, b) => a - b),
        start_time: start,
        end_time: end,
        effective_from: effective,
        created_by: me.profile.id,
      };
      const result =
        existing === undefined
          ? await supabase.from("agent_shift_schedules").insert({ ...values, user_id: userId })
          : await supabase.from("agent_shift_schedules").update(values).eq("id", existing.id);
      if (result.error !== null) {
        throw result.error;
      }
    },
    onSuccess: async () => {
      toast.success(`Shift schedule saved for ${name}.`);
      setError(null);
      await qc.invalidateQueries({ queryKey: ["member-schedule", userId] });
      await qc.invalidateQueries({ queryKey: ["attendance-report"] });
    },
    onError: (saveError) =>{ 
      setError(saveError instanceof Error ? saveError.message : "The shift could not be saved."); },
  });
  return (
    <>
      <Button size="sm" variant="outline" onClick={() =>{  setOpen(true); }}>
        <CalendarClock className="size-3.5" />
        Manage shift
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Shift schedule · {name}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Times use India time (IST). Lateness uses the first clock-in after the scheduled start.
            An end earlier than the start creates an overnight shift.
          </p>
          <div className="space-y-2">
            <Label>Working days</Label>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((day) => (
                <label
                  key={day.value}
                  className="flex items-center gap-2 rounded-md border px-3 py-2 text-sm"
                >
                  <Checkbox
                    checked={days.includes(day.value)}
                    onCheckedChange={(checked) =>{ 
                      setDays((current) =>
                        checked === true
                          ? [...current, day.value]
                          : current.filter((value) => value !== day.value),
                      ); }
                    }
                  />
                  {day.label}
                </label>
              ))}
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor={`start-${userId}`}>Start</Label>
              <Input
                id={`start-${userId}`}
                type="time"
                value={start}
                onChange={(event) =>{  setStart(event.target.value); }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`end-${userId}`}>End</Label>
              <Input
                id={`end-${userId}`}
                type="time"
                value={end}
                onChange={(event) =>{  setEnd(event.target.value); }}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`effective-${userId}`}>Effective from</Label>
              <Input
                id={`effective-${userId}`}
                type="date"
                min={indiaDate()}
                value={effective}
                onChange={(event) =>{  setEffective(event.target.value); }}
              />
            </div>
          </div>
          {schedules.isPending ? (
            <p className="text-sm text-muted-foreground">Loading schedule history…</p>
          ) : schedules.isError ? (
            <p role="alert" className="text-sm text-destructive">
              Schedule history could not load.
            </p>
          ) : (schedules.data?.length ?? 0) === 0 ? (
            <p className="text-sm text-muted-foreground">No shift assigned yet.</p>
          ) : (
            <div className="max-h-36 overflow-y-auto rounded-md border p-3 text-sm">
              <p className="mb-2 font-medium">Schedule history</p>
              {schedules.data?.map((item) => (
                <p key={item.id} className="py-1 text-muted-foreground">
                  From {item.effective_from}: {item.start_time.slice(0, 5)}–
                  {item.end_time.slice(0, 5)} IST
                </p>
              ))}
            </div>
          )}
          {error === null ? null : (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button disabled={save.isPending || effective === ""} onClick={() =>{  save.mutate(); }}>
              {save.isPending ? "Saving…" : "Save shift"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
