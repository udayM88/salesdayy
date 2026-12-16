import { describe, expect, it } from "vitest";
import { nameDigits, directoryMatch, callbackMoment, canDownloadAudio } from "@/lib/touch-tone";
import { shiftWorkSeconds, callStats } from "@/lib/crm";

describe("telephone directory", () => {
  it("matches the telephone alphabets on numeric keys", () => {
    expect(nameDigits("Alex Smith")).toBe("253976484");
    expect(directoryMatch("Alex Smith", "12025550101", "2539")).toBe(true);
    expect(directoryMatch("Alex Smith", "12025550101", "9899")).toBe(false);
  });
  it("supports a typed name and a formatted number without separate tabs", () => {
    expect(directoryMatch("Alex Smith", "+1 (202) 555-0101", "alex")).toBe(true);
    expect(directoryMatch("Alex Smith", "+1 (202) 555-0101", "+12025550101")).toBe(true);
    expect(directoryMatch("Alex Smith", "123", "")).toBe(false);
  });
});
describe("scheduled callback timing", () => {
  const due = "2026-12-16T12:00:00Z";
  const ms = Date.parse(due);
  it("opens the reminder thirty seconds before the scheduled call", () => {
    expect(callbackMoment(due, ms - 30_001)).toBe("waiting");
    expect(callbackMoment(due, ms - 30_000)).toBe("countdown");
    expect(callbackMoment(due, ms - 1)).toBe("countdown");
  });
  it("starts when due, but marks stale callbacks missed", () => {
    expect(callbackMoment(due, ms)).toBe("due");
    expect(callbackMoment(due, ms + 6000)).toBe("missed");
  });
});
describe("personal metrics and recording access", () => {
  it("subtracts an in-progress break from the ticking working time", () => {
    const shift = { clock_in: "2026-12-16T10:00:00Z", clock_out: null };
    const breaks = [{ started_at: "2026-12-16T10:10:00Z", ended_at: null }];
    expect(shiftWorkSeconds(shift, breaks, Date.parse("2026-12-16T10:15:00Z"))).toEqual({
      total: 900,
      onBreak: 300,
      worked: 600,
    });
  });
  it("averages only connected calls", () => {
    expect(
      callStats([
        { connected: true, talk_seconds: 60, disposition: null },
        { connected: true, talk_seconds: 120, disposition: null },
        { connected: false, talk_seconds: 999, disposition: null },
      ]),
    ).toMatchObject({ calls: 3, connected: 2, avgTalk: 90 });
  });
  it("reserves the audio download action for admins", () => {
    expect(canDownloadAudio(false)).toBe(false);
    expect(canDownloadAudio(true)).toBe(true);
  });
});
