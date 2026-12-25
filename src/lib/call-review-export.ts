import { z } from "zod";
import { auditScore, transcriptText } from "@/lib/call-review";
import type { Audit, TranscriptSegment } from "@/lib/call-review";

export async function transcriptWord(
  title: string,
  callId: string,
  text: string,
  segments: Array<TranscriptSegment>,
): Promise<Blob> {
  const { Document, Packer, Paragraph, TextRun, HeadingLevel } = await import("docx");
  const doc = new Document({
    sections: [
      {
        children: [
          new Paragraph({ text: `PulseDial | ${title}`, heading: HeadingLevel.TITLE }),
          new Paragraph({ children: [new TextRun(`Call ID: ${callId}`)] }),
          new Paragraph({ text: "Call transcript", heading: HeadingLevel.HEADING_1 }),
          ...transcriptText(text, segments)
            .split("\n")
            .map((line) => new Paragraph({ children: [new TextRun(line)] })),
        ],
      },
    ],
  });
  return Packer.toBlob(doc);
}

export function saveDownload(content: Blob, filename: string): void {
  const url = URL.createObjectURL(content);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export async function reportPdf(
  title: string,
  text: string,
  segments: Array<TranscriptSegment>,
  audit: Audit | null,
): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF();
  let y = 18;
  const line = (value: string): void => {
    const lines = z.array(z.string()).parse(doc.splitTextToSize(value, 175));
    for (const part of lines) {
      if (y > 275) {
        doc.addPage();
        y = 18;
      }
      doc.text(part, 18, y);
      y += 6;
    }
    y += 3;
  };
  doc.setFontSize(16);
  line(`PulseDial | ${title}`);
  doc.setFontSize(10);
  if (audit !== null) {
    line(`AI QA rating: ${auditScore(audit) ?? "Not rated"}/100 (observable criteria only)`);
    line(audit.summary);
    for (const criterion of audit.criteria) {
      line(
        `${criterion.name}: ${criterion.score ?? "N/A"}/20\nEvidence: ${criterion.evidence}\nCoaching: ${criterion.coaching}`,
      );
    }
    line(`Strengths: ${audit.strengths.join("; ")}`);
    line(`Improvements: ${audit.improvements.join("; ")}`);
    line(`Objections: ${audit.objections.join("; ")}`);
    line(`Next steps: ${audit.next_steps.join("; ")}`);
    line(`Compliance concerns: ${audit.compliance_flags.join("; ") || "None identified"}`);
  }
  line("Transcript");
  line(transcriptText(text, segments));
  doc.save(`${title.replaceAll(/[^\w-]/gu, "_")}_audit.pdf`);
}
