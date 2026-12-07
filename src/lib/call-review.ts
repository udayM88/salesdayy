import { z } from "zod";

export const segmentSchema = z.object({
  start: z.number().nonnegative(),
  end: z.number().nonnegative(),
  speaker: z.string(),
  text: z.string(),
});
export const auditSchema = z.object({
  summary: z.string(),
  criteria: z
    .array(
      z.object({
        name: z.enum([
          "Compliance",
          "Opening & value",
          "Discovery",
          "Objection handling",
          "Next steps",
        ]),
        score: z.number().int().min(0).max(20).nullable(),
        evidence: z.string(),
        coaching: z.string(),
      }),
    )
    .length(5),
  strengths: z.array(z.string()),
  improvements: z.array(z.string()),
  objections: z.array(z.string()),
  next_steps: z.array(z.string()),
  compliance_flags: z.array(z.string()),
});
export type Audit = z.infer<typeof auditSchema>;
export type TranscriptSegment = z.infer<typeof segmentSchema>;

export function auditScore(audit: Audit): number | null {
  const scored = audit.criteria.filter((criterion) => criterion.score !== null);
  if (scored.length === 0) {
    return null;
  }
  return Math.round(
    (scored.reduce((sum, criterion) => sum + (criterion.score ?? 0), 0) / (scored.length * 20)) *
      100,
  );
}

export function reviewAccess(owner: string, caller: string, isAdmin: boolean): boolean {
  return owner === caller || isAdmin;
}

export function transcriptText(text: string, segments: Array<TranscriptSegment>): string {
  if (segments.length === 0) {
    return text;
  }
  return segments
    .map(
      (segment) =>
        `[${Math.floor(segment.start / 60)}:${String(Math.floor(segment.start % 60)).padStart(2, "0")}] ${segment.speaker}: ${segment.text}`,
    )
    .join("\n\n");
}
