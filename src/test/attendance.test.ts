import { describe, expect, it } from "vitest";
import { attendanceCsv, attendanceRange, buildAttendanceRows } from "@/lib/attendance";
import type { ShiftSchedule, ShiftWithBreaks } from "@/lib/attendance";
import type { Profile } from "@/lib/crm";

const profile: Profile = {
  id: "10000000-0000-0000-0000-000000000001",
  full_name: "Test BDR",
  email: "test@thesalesbridge.com",
  title: "Sales Executive",
  status: "offline",
  status_since: "2026-12-17T00:00:00Z",
  created_at: "2026-12-01T00:00:00Z",
  access_status: "active",
  access_changed_at: null,
  access_changed_by: null,
};

function schedule(start: string, end: string): ShiftSchedule {
  return {
    id: "20000000-0000-0000-0000-000000000001",
    user_id: profile.id,
    workdays: [0, 1, 2, 3, 4, 5, 6],
    start_time: start,
    end_time: end,
    effective_from: "2026-12-01",
    created_by: profile.id,
    created_at: "2026-12-01T00:00:00Z",
  };
}

function shift(clockIn: string, clockOut: string, withBreak = false): ShiftWithBreaks {
  return {
    id: "30000000-0000-0000-0000-000000000001",
    user_id: profile.id,
    clock_in: clockIn,
    clock_out: clockOut,
    created_at: clockIn,
    breaks: withBreak ? [{
      id: "40000000-0000-0000-0000-000000000001",
      shift_id: "30000000-0000-0000-0000-000000000001",
      user_id: profile.id,
      kind: "lunch",
      started_at: "2026-12-17T07:30:00Z",
      ended_at: "2026-12-17T08:30:00Z",
    }] : [],
  };
}

describe("attendance reporting", () => {
  it("marks the first clock-in late and subtracts breaks from working time", () => {
    const range = attendanceRange("day", "2026-12-17", "", "", "");
    const rows = buildAttendanceRows([profile], [shift("2026-12-17T04:00:00Z", "2026-12-17T12:30:00Z", true)], [schedule("09:00", "18:00")], range, new Date("2026-12-17T13:00:00Z"));
    expect(rows[0]?.state).toBe("Late");
    expect(rows[0]?.lateMinutes).toBe(30);
    expect(rows[0]?.workedSeconds).toBe(27_000);
    expect(rows[0]?.breakSeconds).toBe(3600);
  });

  it("treats an exact scheduled clock-in as on time", () => {
    const range = attendanceRange("day", "2026-12-17", "", "", "");
    const rows = buildAttendanceRows([profile], [shift("2026-12-17T03:30:00Z", "2026-12-17T12:30:00Z")], [schedule("09:00", "18:00")], range, new Date("2026-12-17T13:00:00Z"));
    expect(rows[0]?.state).toBe("On time");
    expect(rows[0]?.lateMinutes).toBe(0);
  });

  it("keeps an overnight shift on its scheduled workday", () => {
    const range = attendanceRange("day", "2026-12-17", "", "", "");
    const rows = buildAttendanceRows([profile], [shift("2026-12-17T17:30:00Z", "2026-12-17T23:30:00Z")], [schedule("22:00", "06:00")], range, new Date("2026-12-18T01:30:00Z"));
    expect(rows[0]?.date).toBe("2026-12-17");
    expect(rows[0]?.lateMinutes).toBe(60);
    expect(rows[0]?.workedSeconds).toBe(21_600);
  });

  it("guards spreadsheet formulas in attendance CSV", () => {
    const range = attendanceRange("day", "2026-12-17", "", "", "");
    const rows = buildAttendanceRows([{ ...profile, full_name: "=FORMULA" }], [], [], range, new Date("2026-12-17T13:00:00Z"));
    expect(attendanceCsv(rows)).toContain("\"'=FORMULA\"");
  });
});
