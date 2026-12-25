import { describe, expect, it } from "vitest";
import { shiftMetricSummary } from "@/lib/shift-dashboard";
import type { ShiftMetricCall } from "@/lib/shift-dashboard";
import { shiftWorkSeconds } from "@/lib/crm";
import type { Break } from "@/lib/crm";

const shift = { clock_in: "2026-12-24T09:00:00Z", clock_out: "2026-12-24T17:00:00Z" };
const now = Date.parse("2026-12-25T09:00:00Z");

function pause(id: string, start: string, end: string | null): Break {
  return {
    id,
    shift_id: "shift",
    user_id: "agent",
    kind: "lunch",
    started_at: start,
    ended_at: end,
  };
}

function call(id: string, start: string, connected = true, seconds = 120): ShiftMetricCall {
  return {
    id,
    started_at: start,
    connected_at: connected ? start : null,
    ended_at: start,
    connected,
    talk_seconds: seconds,
    status: "completed",
  };
}

describe("real shift metric summaries", () => {
  it("uses the same selected-shift calls for KPIs and chart totals", () => {
    const result = shiftMetricSummary(
      shift,
      [],
      [
        call("a", "2026-12-24T09:15:00Z"),
        call("b", "2026-12-24T10:30:00Z", false),
        call("outside", "2026-12-24T08:00:00Z"),
        call("boundary", shift.clock_out),
      ],
      now,
    );
    expect(result.calls).toBe(2);
    expect(result.connected).toBe(1);
    expect(result.connectRate).toBe(50);
    expect(result.avgTalk).toBe(120);
    expect(result.buckets.reduce((sum, item) => sum + item.calls, 0)).toBe(2);
    expect(result.buckets.reduce((sum, item) => sum + item.connected, 0)).toBe(1);
    expect(result.buckets.reduce((sum, item) => sum + item.talkMinutes, 0)).toBe(2);
  });

  it("bounds breaks to the shift and counts overlaps only once", () => {
    const totals = shiftWorkSeconds(
      shift,
      [
        pause("a", "2026-12-24T12:00:00Z", "2026-12-24T12:45:00Z"),
        pause("b", "2026-12-24T12:30:00Z", "2026-12-24T13:00:00Z"),
        pause("outside", "2026-12-24T07:00:00Z", "2026-12-24T08:00:00Z"),
      ],
      now,
    );
    expect(totals).toEqual({ total: 28_800, onBreak: 3600, worked: 25_200 });
  });

  it("freezes a completed shift and its unfinished break at clock-out", () => {
    const breaks = [pause("open", "2026-12-24T16:45:00Z", null)];
    const before = shiftMetricSummary(shift, breaks, [], now);
    const later = shiftMetricSummary(shift, breaks, [], now + 7 * 86_400_000);
    expect(later.totals).toEqual(before.totals);
    expect(later.breaks[0]?.seconds).toBe(900);
    expect(later.breaks[0]?.ongoing).toBe(false);
  });

  it("calculates ongoing talk only after connection and excludes ringing time", () => {
    const result = shiftMetricSummary(
      { ...shift, clock_out: null },
      [],
      [
        {
          ...call("live", "2026-12-24T09:00:00Z"),
          connected_at: "2026-12-24T09:02:00Z",
          ended_at: null,
          status: "active",
          talk_seconds: 0,
        },
      ],
      Date.parse("2026-12-24T09:05:00Z"),
    );
    expect(result.avgTalk).toBe(180);
    expect(result.buckets[0]?.talkMinutes).toBe(3);
  });

  it("shows actual multi-day durations without generating more than twelve buckets", () => {
    const result = shiftMetricSummary(
      { clock_in: "2026-12-17T09:00:00Z", clock_out: "2026-12-24T09:00:00Z" },
      [],
      [],
      now,
    );
    expect(result.longShift).toBe(true);
    expect(result.totals.total).toBe(7 * 86_400);
    expect(result.buckets.length).toBeLessThanOrEqual(12);
    expect(result.connectRate).toBe(0);
  });

  it("does not let breaks extend beyond the present or outside the shift", () => {
    const result = shiftMetricSummary(
      { ...shift, clock_out: null },
      [
        pause("active", "2026-12-24T09:30:00Z", null),
        pause("future", "2026-12-24T12:00:00Z", null),
      ],
      [],
      Date.parse("2026-12-24T10:00:00Z"),
    );
    expect(result.totals).toEqual({ total: 3600, onBreak: 1800, worked: 1800 });
    expect(result.breakCount).toBe(1);
    expect(result.breaks[0]?.ongoing).toBe(true);
    expect(result.workShare).toBe(50);
  });
});
