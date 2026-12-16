import { describe, expect, it } from "vitest";
import {
  WORD_MIME,
  resourceFileError,
  resourceMimeType,
  sanitizeWordHtml,
} from "@/lib/campaign-resources";

describe("campaign resources", () => {
  it("accepts only Word documents for calling scripts", () => {
    const word = new File(["word"], "Discovery script.docx", { type: WORD_MIME });
    const pdf = new File(["pdf"], "Discovery script.pdf", { type: "application/pdf" });
    expect(resourceFileError(word, "script")).toBeNull();
    expect(resourceFileError(pdf, "script")).toBe(
      "Calling scripts must be Word (.docx) documents.",
    );
  });

  it("allows supported collateral and rejects empty files", () => {
    const deck = new File(["deck"], "Product overview.pptx");
    const empty = new File([], "Empty.pdf");
    expect(resourceMimeType(deck.name)).toBe(
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    );
    expect(resourceFileError(deck, "collateral")).toBeNull();
    expect(resourceFileError(empty, "collateral")).toBe("Choose a non-empty file.");
  });

  it("removes active content and secures links in rendered Word HTML", () => {
    const clean = sanitizeWordHtml(
      '<h1 onclick="alert(1)">Opening</h1><script>alert(1)</script><a href="https://example.com">Site</a>',
    );
    expect(clean).toContain("<h1>Opening</h1>");
    expect(clean).not.toContain("script");
    expect(clean).not.toContain("onclick");
    expect(clean).toContain('target="_blank"');
    expect(clean).toContain('rel="noopener noreferrer"');
  });
});
