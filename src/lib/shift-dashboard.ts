import { shiftWorkSeconds } from "@/lib/crm";
import type { Break, Call, Shift } from "@/lib/crm";

export type ShiftMetricCall = Pick<
  Call,
  "id" | "started_at" | "connected_at" | "ended_at" | "connected" | "talk_seconds" | "status"
>;
export type ShiftCallBucket = {
  start: number;
  calls: number;
  connected: number;
  talkMinutes: number;
};
export type ShiftBreakEntry = {
  id: string;
  kind: string;
  startedAt: number;
  endedAt: number;
  seconds: number;
  ongoing: boolean;
};

export type ShiftMetricSummary = {
  totals: ReturnType<typeof shiftWorkSeconds>;
  calls: number;
  connected: number;
  connectRate: number;
  avgTalk: number;
  breakCount: number;
  workShare: number;
  longShift: boolean;
  buckets: Array<ShiftCallBucket>;
  breaks: Array<ShiftBreakEntry>;
  bucketHours: number;
};

export function shiftMetricSummary(
  shift: Pick<Shift, "clock_in" | "clock_out">,
  breaks: Array<Break>,
  calls: Array<ShiftMetricCall>,
  now: number,
): ShiftMetricSummary {
  const start = new Date(shift.clock_in).getTime();
  const end = Math.max(
    start,
    Math.min(now, shift.clock_out === null ? now : new Date(shift.clock_out).getTime()),
  );
  const totals = shiftWorkSeconds(shift, breaks, now);
  const bucketHours = Math.max(1, Math.ceil((end - start) / 3_600_000 / 12));
  const bucketMs = bucketHours * 3_600_000;
  const buckets: Array<ShiftCallBucket> = Array.from(
    { length: Math.max(1, Math.ceil((end - start) / bucketMs)) },
    (_, index) => ({ start: start + index * bucketMs, calls: 0, connected: 0, talkMinutes: 0 }),
  );
  let count = 0;
  let connected = 0;
  let talk = 0;
  for (const call of calls) {
    const at = new Date(call.started_at).getTime();
    if (!Number.isFinite(at) || at < start || at >= end) {
      continue;
    }
    const bucket = buckets[Math.floor((at - start) / bucketMs)];
    if (bucket === undefined) {
      continue;
    }
    const liveTalk =
      call.status === "active" && call.connected_at !== null && call.ended_at === null
        ? Math.max(0, Math.floor((end - new Date(call.connected_at).getTime()) / 1000))
        : Math.max(0, call.talk_seconds);
    const seconds = call.connected ? liveTalk : 0;
    count += 1;
    connected += call.connected ? 1 : 0;
    talk += seconds;
    bucket.calls += 1;
    bucket.connected += call.connected ? 1 : 0;
    bucket.talkMinutes += seconds / 60;
  }
  const entries = breaks
    .flatMap((item) => {
      const from = Math.max(start, new Date(item.started_at).getTime());
      const to = Math.min(end, item.ended_at === null ? end : new Date(item.ended_at).getTime());
      if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) {
        return [];
      }
      return [
        {
          id: item.id,
          kind: item.kind,
          startedAt: from,
          endedAt: to,
          seconds: Math.round((to - from) / 1000),
          ongoing: shift.clock_out === null && item.ended_at === null,
        },
      ];
    })
    .toSorted((a, b) => a.startedAt - b.startedAt);
  return {
    totals,
    calls: count,
    connected,
    connectRate: count === 0 ? 0 : (connected / count) * 100,
    avgTalk: connected === 0 ? 0 : talk / connected,
    breakCount: entries.length,
    workShare: totals.total === 0 ? 0 : (totals.worked / totals.total) * 100,
    longShift: totals.total > 86_400,
    buckets,
    breaks: entries,
    bucketHours,
  };
}
