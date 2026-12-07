import { describe, expect, it } from "vitest";
import { auditScore, reviewAccess } from "@/lib/call-review";
import type { Audit } from "@/lib/call-review";

describe("call review", () => {
  it("agents can review only their own calls", () => {
    expect(reviewAccess("agent-a", "agent-a", false)).toBe(true);
    expect(reviewAccess("agent-a", "agent-b", false)).toBe(false);
  });
  it("admins can review another agent's calls", () => {
    expect(reviewAccess("agent-a", "admin", true)).toBe(true);
  });
  it("rates observed criteria on a 100-point scale without treating N/A as failure", () => {
    const audit: Audit = {
      summary: "",
      strengths: [],
      improvements: [],
      objections: [],
      next_steps: [],
      compliance_flags: [],
      criteria: [
        { name: "Compliance", score: null, evidence: "", coaching: "" },
        { name: "Opening & value", score: 15, evidence: "", coaching: "" },
        { name: "Discovery", score: 15, evidence: "", coaching: "" },
        { name: "Objection handling", score: null, evidence: "", coaching: "" },
        { name: "Next steps", score: 15, evidence: "", coaching: "" },
      ],
    };
    expect(auditScore(audit)).toBe(75);
    expect(
      auditScore({
        ...audit,
        criteria: audit.criteria.map((criterion) => ({
          name: criterion.name,
          evidence: criterion.evidence,
          coaching: criterion.coaching,
          score: null,
        })),
      }),
    ).toBeNull();
  });
});
