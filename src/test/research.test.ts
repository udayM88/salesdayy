import { describe, expect, it } from "vitest";
import { qualityDecisionError, researchSchema } from "@/lib/research";
import { transcriptWord } from "@/lib/call-review-export";
import { mapImportRows, validateProspect } from "@/lib/crm";

describe("research workflow", () => {
  it("saves incomplete research without weakening the pre-call gate", () => {
    expect(
      researchSchema.safeParse({
        first_name: "Alex",
        last_name: "",
        job_title: "",
        linkedin_url: "",
        company: "",
        phone: "",
        email: "",
        notes: "",
        campaign_id: "d1111111-1111-4111-8111-111111111111",
      }).success,
    ).toBe(true);
    expect(
      validateProspect({ first_name: "Alex", last_name: "", job_title: "", linkedin_url: "" }),
    ).toHaveProperty("last_name");
  });
  it("keeps email-only research and international phone prefixes during import", () => {
    const result = mapImportRows([{ Email: "alex@example.test" }, { Phone: "+15550009993" }]);
    expect(result.leads).toHaveLength(2);
    expect(result.leads[0]?.email).toBe("alex@example.test");
    expect(result.leads[1]?.phone).toBe("+15550009993");
  });
  it("requires approval before delivery", () => {
    expect(qualityDecisionError("pending", "delivered", "")).not.toBeNull();
    expect(qualityDecisionError("approved", "delivered", "")).toBeNull();
  });
  it("requires feedback when returning a converted lead", () => {
    expect(qualityDecisionError("pending", "returned", "   ")).not.toBeNull();
    expect(qualityDecisionError("pending", "returned", "Verify the email")).toBeNull();
  });
  it("allows campaign-qualified leads to be delivered with their route preserved", () => {
    expect(qualityDecisionError("pending", "qualified", "Missing email verification")).toBeNull();
    expect(qualityDecisionError("qualified", "delivered", "Missing email verification")).toBeNull();
  });
  it("requires a disqualification reason and blocks repeat decisions", () => {
    expect(qualityDecisionError("pending", "disqualified", "")).not.toBeNull();
    expect(qualityDecisionError("approved", "disqualified", "Wrong title")).not.toBeNull();
  });
  it("creates a real Word document for a saved call transcript", async () => {
    const blob = await transcriptWord("Alex", "call-123", "Hello prospect", []);
    expect(blob.type).toBe(
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    );
    expect(blob.size).toBeGreaterThan(1000);
  });
});
