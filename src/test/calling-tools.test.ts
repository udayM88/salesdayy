import { describe, expect, it } from "vitest";
import { canCoachCall, canPreviewVoicemail } from "@/lib/calling-tools";
describe("calling tools", () => {
  it("coaches only the caller's own active call", () => {
    expect(canCoachCall("a", "a", "active")).toBe(true);
    expect(canCoachCall("a", "b", "active")).toBe(false);
    expect(canCoachCall("a", "a", "completed")).toBe(false);
  });
  it("voicemail previews are allowed only on an unheld voicemail connection", () => {
    expect(canPreviewVoicemail("live", false, false)).toBe(true);
    expect(canPreviewVoicemail("ringing", false, false)).toBe(false);
    expect(canPreviewVoicemail("live", true, false)).toBe(false);
    expect(canPreviewVoicemail("live", false, true)).toBe(false);
  });
});
