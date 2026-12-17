export const INDIA_TIMEZONE = "Asia/Kolkata";
export const INDIA_OFFSET = "+05:30";

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function indiaDate(value: Date | string = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: INDIA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date(value.valueOf()));
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  if (year === undefined || month === undefined || day === undefined) {
    return "";
  }
  return `${year}-${month}-${day}`;
}

export function indiaTime(value: Date | string): string {
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: INDIA_TIMEZONE,
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(value.valueOf()));
}

export function indiaDateTime(value: Date | string): string {
  return `${indiaDate(value)} ${indiaTime(value)} IST`;
}

export function indiaStartISO(date: string): string {
  return new Date(`${date}T00:00:00${INDIA_OFFSET}`).toISOString();
}

export function indiaDateTimeISO(date: string, time: string): string {
  return new Date(`${date}T${time}:00${INDIA_OFFSET}`).toISOString();
}

export function addDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`);
  value.setUTCDate(value.getUTCDate() + days);
  return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
}

export function monthStart(date: string): string {
  return `${date.slice(0, 7)}-01`;
}

export function monthEnd(date: string): string {
  const start = monthStart(date);
  const next = new Date(`${start}T00:00:00Z`);
  next.setUTCMonth(next.getUTCMonth() + 1);
  return addDays(`${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-01`, -1);
}

export function indiaWeekday(date: string): number {
  return new Date(`${date}T12:00:00${INDIA_OFFSET}`).getUTCDay();
}

export type DateRange = { from: string; to: string; fromISO: string; toISO: string };

export function dateRange(mode: string, fromValue: string, toValue: string): DateRange {
  const today = indiaDate();
  let from = today;
  let to = today;
  if (mode === "week") {
    from = addDays(today, -6);
  } else if (mode === "month") {
    from = monthStart(today);
    to = monthEnd(today);
  } else if (mode === "custom" && fromValue !== "" && toValue !== "") {
    from = fromValue <= toValue ? fromValue : toValue;
    to = fromValue <= toValue ? toValue : fromValue;
  } else if (mode === "day" && fromValue !== "") {
    from = fromValue;
    to = fromValue;
  }
  return { from, to, fromISO: indiaStartISO(from), toISO: indiaStartISO(addDays(to, 1)) };
}

export function minutesBetween(later: string, earlier: string): number {
  return Math.max(
    0,
    Math.floor((new Date(later).getTime() - new Date(earlier).getTime()) / 60_000),
  );
}
