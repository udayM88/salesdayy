import { z } from "zod";

export const battlecardSchema = z.object({
  title: z.string().trim().min(1).max(120),
  objection: z.string().trim().min(1).max(1000),
  response: z.string().trim().min(1).max(2000),
  question: z.string().trim().max(500),
  active: z.boolean(),
});
export const coachingSchema = z.object({
  heading: z.string(),
  acknowledgement: z.string(),
  response: z.string(),
  question: z.string(),
  caution: z.string(),
  stop_pitch: z.boolean(),
});
export type Coaching = z.infer<typeof coachingSchema>;
export function canCoachCall(owner: string, caller: string, status: string): boolean {
  return owner === caller && status === "active";
}
export function canPreviewVoicemail(phase: string, answered: boolean, held: boolean): boolean {
  return phase === "live" && !answered && !held;
}
