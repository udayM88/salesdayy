import { z } from "zod";

const domainPattern = /^(?=.{1,253}$)[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?(?::\d{1,5})?$/u;
const usernamePattern = /^[^\s@]+$/u;

export const sipSettingsSchema = z.object({
  server: z
    .string()
    .trim()
    .min(1, "Enter the secure WebSocket URL")
    .max(500)
    .refine((value) => {
      try {
        const url = new URL(value);
        return url.protocol === "wss:" && url.username === "" && url.password === "";
      } catch {
        return false;
      }
    }, "Use a valid wss:// URL without embedded credentials"),
  domain: z
    .string()
    .trim()
    .regex(domainPattern, "Enter the SIP domain, for example pbx.example.com"),
  username: z
    .string()
    .trim()
    .min(1, "Enter the SIP extension or username")
    .max(128)
    .regex(usernamePattern, "Enter only the extension or username, without @domain"),
  authUsername: z
    .string()
    .trim()
    .max(128)
    .refine((value) => value === "" || usernamePattern.test(value), "Auth ID cannot contain spaces or @"),
  displayName: z.string().trim().max(100),
});

export const sipAccountSchema = sipSettingsSchema.extend({
  password: z.string().min(1, "Enter the SIP password").max(256),
});

export type SipSettings = z.infer<typeof sipSettingsSchema>;
export type SipAccount = z.infer<typeof sipAccountSchema>;
export type SipStatus = "disconnected" | "connecting" | "registered" | "failed";

export const emptySipAccount: SipAccount = {
  server: "",
  domain: "",
  username: "",
  authUsername: "",
  displayName: "",
  password: "",
};

function storageKey(userId: string): string {
  return `pulsedial.sip-settings.${userId}`;
}

export function loadSipSettings(userId: string): SipSettings | null {
  const stored = localStorage.getItem(storageKey(userId));
  if (stored === null) {
    return null;
  }
  try {
    const parsed = sipSettingsSchema.safeParse(JSON.parse(stored));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function saveSipSettings(userId: string, account: SipAccount): void {
  const settings: SipSettings = {
    server: account.server,
    domain: account.domain,
    username: account.username,
    authUsername: account.authUsername,
    displayName: account.displayName,
  };
  localStorage.setItem(storageKey(userId), JSON.stringify(settings));
}

export function sipTarget(phone: string, domain: string): string | null {
  const normalized = phone.trim().replaceAll(/[\s().-]/gu, "");
  if (!/^\+?[0-9*#]+$/u.test(normalized) || !domainPattern.test(domain.trim())) {
    return null;
  }
  return `sip:${normalized}@${domain.trim()}`;
}

const statusLabels: Record<SipStatus, string> = {
  disconnected: "Simulated line",
  connecting: "Connecting to PBX",
  registered: "PBX connected",
  failed: "PBX needs attention",
};

export function sipStatusLabel(status: SipStatus): string {
  return statusLabels[status];
}
