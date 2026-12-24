import { describe, expect, it } from "vitest";
import {
  callProgressLocked,
  appendDialKey,
  campaignContacts,
  dialNumberError,
  dialProspectErrors,
  matchingDialContact,
  normalizeDialNumber,
} from "@/lib/manual-dial";
import type { Lead } from "@/lib/crm";

function contact(id: string, campaign: string, owner: string): Lead {
  return {
    id,
    campaign_id: campaign,
    assigned_to: owner,
    first_name: "Alex",
    last_name: "Smith",
    job_title: "Director",
    company: "Acme",
    linkedin_url: "linkedin.com/in/alex",
    phone: "+1 (202) 555-0101",
    email: "",
    notes: "",
    status: "new",
    is_dnc: false,
    callback_at: null,
    callback_state: "none",
    callback_reason: "",
    callback_claimed_at: null,
    last_called_at: null,
    created_at: "2026-12-16T00:00:00Z",
    updated_at: "2026-12-16T00:00:00Z",
  };
}

describe("campaign-first manual dialing", () => {
  it("builds valid keypad destinations without corrupting prefixes or contact searches", () => {
    expect(appendDialKey("Alex", "2")).toBe("2");
    expect(appendDialKey("+1 (202)", "5")).toBe("+12025");
    expect(appendDialKey("202", "+")).toBe("+202");
    expect(appendDialKey("+202", "+")).toBe("+202");
    expect(appendDialKey("202", "Enter")).toBe("202");
    expect(appendDialKey("9".repeat(30), "1")).toBe("9".repeat(30));
    expect(appendDialKey(`+${"9".repeat(30)}`, "1")).toBe(`+${"9".repeat(30)}`);
  });
  it("keeps queue and lookup under the selected campaign and agent", () => {
    expect(
      campaignContacts(
        [contact("a", "c1", "u1"), contact("b", "c2", "u1"), contact("c", "c1", "u2")],
        "c1",
        "u1",
      ).map((lead) => lead.id),
    ).toEqual(["a"]);
    expect(campaignContacts([contact("a", "c1", "u1")], null, "u1")).toEqual([]);
  });
  it("reuses the exact dialed number despite display punctuation", () => {
    expect(normalizeDialNumber("+1 (202) 555-0101")).toBe("+12025550101");
    expect(matchingDialContact([contact("a", "c1", "u1")], "+12025550101")?.id).toBe("a");
    expect(matchingDialContact([contact("a", "c1", "u1")], "999")).toBeNull();
  });
  it("requires first name, last name, job title, company and LinkedIn before completing wrap-up", () => {
    const valid = contact("a", "c1", "u1");
    expect(dialProspectErrors(valid)).toEqual({});
    expect(
      dialProspectErrors({
        ...valid,
        first_name: "",
        last_name: "",
        job_title: "",
        company: "",
        linkedin_url: "",
      }),
    ).toMatchObject({
      first_name: "First name is required",
      last_name: "Last name is required",
      job_title: "Job title is required",
      company: "Company name is required",
      linkedin_url: "LinkedIn profile URL is required",
    });
  });
  it("accepts phone numbers and extensions but rejects invalid destinations", () => {
    expect(dialNumberError("+1 (202) 555-0101")).toBeNull();
    expect(dialNumberError("101")).toBeNull();
    expect(dialNumberError("not a number")).not.toBeNull();
  });
  it("allows another record only after disconnection and saved outcome", () => {
    expect(callProgressLocked("ringing", false)).toBe(true);
    expect(callProgressLocked("live", false)).toBe(true);
    expect(callProgressLocked("wrap_up", false)).toBe(true);
    expect(callProgressLocked("idle", true)).toBe(true);
    expect(callProgressLocked("idle", false)).toBe(false);
  });
});
