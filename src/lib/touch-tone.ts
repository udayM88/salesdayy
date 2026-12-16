export const TOUCH_KEYS = [
  { digit: "1", letters: "" },
  { digit: "2", letters: "ABC" },
  { digit: "3", letters: "DEF" },
  { digit: "4", letters: "GHI" },
  { digit: "5", letters: "JKL" },
  { digit: "6", letters: "MNO" },
  { digit: "7", letters: "PQRS" },
  { digit: "8", letters: "TUV" },
  { digit: "9", letters: "WXYZ" },
  { digit: "*", letters: "" },
  { digit: "0", letters: "+" },
  { digit: "#", letters: "" },
];

export function nameDigits(name: string): string {
  return name
    .toUpperCase()
    .split("")
    .map((letter) => TOUCH_KEYS.find((key) => key.letters.includes(letter))?.digit ?? "")
    .join("");
}

export function directoryMatch(name: string, phone: string, input: string): boolean {
  const query = input.trim().toLowerCase();
  if (query === "") {
    return false;
  }
  return (
    name.toLowerCase().includes(query) ||
    phone.replaceAll(/[\s().-]/gu, "").includes(query) ||
    (/^\d+$/u.test(query) && nameDigits(name).includes(query))
  );
}

export function callbackMoment(
  at: string,
  now: number,
): "waiting" | "countdown" | "due" | "missed" {
  const remaining = new Date(at).getTime() - now;
  if (remaining > 30_000) {
    return "waiting";
  }
  if (remaining > 0) {
    return "countdown";
  }
  return remaining >= -5000 ? "due" : "missed";
}

export function canDownloadAudio(isAdmin: boolean): boolean {
  return isAdmin;
}
