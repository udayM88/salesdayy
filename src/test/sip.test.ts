import { describe, expect, it } from "vitest";
import {
  emptySipAccount,
  loadSipSettings,
  saveSipSettings,
  sipAccountSchema,
  sipStatusLabel,
  sipTarget,
} from "@/lib/sip";

describe("SIP account validation", () => {
  it("accepts a provider-neutral secure WebSocket account", () => {
    const result = sipAccountSchema.safeParse({
      ...emptySipAccount,
      server: "wss://pbx.example.com:7443",
      domain: "pbx.example.com",
      username: "1001",
      password: "secret",
    });
    expect(result.success).toBe(true);
  });

  it("rejects insecure WebSockets and embedded credentials", () => {
    for (const server of ["ws://pbx.example.com", "wss://user:secret@pbx.example.com"]) {
      const result = sipAccountSchema.safeParse({
        ...emptySipAccount,
        server,
        domain: "pbx.example.com",
        username: "1001",
        password: "secret",
      });
      expect(result.success).toBe(false);
    }
  });

  it("requires the extension password", () => {
    const result = sipAccountSchema.safeParse({
      ...emptySipAccount,
      server: "wss://pbx.example.com",
      domain: "pbx.example.com",
      username: "1001",
      password: "",
    });
    expect(result.success).toBe(false);
  });

  it("persists non-secret settings without the SIP password", () => {
    saveSipSettings("agent-1", {
      ...emptySipAccount,
      server: "wss://pbx.example.com",
      domain: "pbx.example.com",
      username: "1001",
      password: "do-not-save-this",
    });
    const saved = loadSipSettings("agent-1");
    expect(saved?.username).toBe("1001");
    expect(JSON.stringify(saved)).not.toContain("do-not-save-this");
  });
});

describe("SIP dialing", () => {
  it("normalizes common phone formatting for any SIP domain", () => {
    expect(sipTarget("+1 (415) 555-0134", "pbx.example.com")).toBe(
      "sip:+14155550134@pbx.example.com",
    );
  });

  it("rejects invalid numbers instead of sending an unsafe SIP URI", () => {
    expect(sipTarget("+1 415;transport=udp", "pbx.example.com")).toBeNull();
    expect(sipTarget("+14155550134", "not a domain")).toBeNull();
  });

  it("labels unconfigured lines as simulations", () => {
    expect(sipStatusLabel("disconnected")).toBe("Simulated line");
    expect(sipStatusLabel("registered")).toBe("PBX connected");
  });
});
