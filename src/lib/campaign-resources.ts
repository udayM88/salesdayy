import DOMPurify from "dompurify";
import type { Database } from "@/integrations/supabase/types";

export type CampaignResource = Database["public"]["Tables"]["campaign_resources"]["Row"];
export type ResourceKind = CampaignResource["kind"];

export const WORD_MIME =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
export const MAX_RESOURCE_BYTES = 20 * 1024 * 1024;

const MIME_BY_EXTENSION = new Map([
  ["docx", WORD_MIME],
  ["pdf", "application/pdf"],
  ["pptx", "application/vnd.openxmlformats-officedocument.presentationml.presentation"],
  ["xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
  ["png", "image/png"],
  ["jpg", "image/jpeg"],
  ["jpeg", "image/jpeg"],
  ["webp", "image/webp"],
]);

export const SCRIPT_ACCEPT = ".docx";
export const COLLATERAL_ACCEPT = ".pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.webp";

export function resourceMimeType(filename: string): string | null {
  const extension = filename.split(".").at(-1)?.toLowerCase() ?? "";
  return MIME_BY_EXTENSION.get(extension) ?? null;
}

export function resourceFileError(file: File, kind: ResourceKind): string | null {
  if (file.size === 0) {
    return "Choose a non-empty file.";
  }
  if (file.size > MAX_RESOURCE_BYTES) {
    return "Files must be 20 MB or smaller.";
  }
  const mime = resourceMimeType(file.name);
  if (mime === null) {
    return kind === "script"
      ? "Choose a Word (.docx) calling script."
      : "Choose a PDF, Word, PowerPoint, Excel, PNG, JPG or WebP file.";
  }
  if (kind === "script" && mime !== WORD_MIME) {
    return "Calling scripts must be Word (.docx) documents.";
  }
  return null;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// Mammoth produces presentation HTML; only a safe, narrow subset reaches the page.
export function sanitizeWordHtml(html: string): string {
  const clean = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "script", "iframe", "object", "embed", "form", "meta", "link"],
    FORBID_ATTR: ["style", "class"],
  });
  const parsed = new DOMParser().parseFromString(clean, "text/html");
  for (const link of parsed.querySelectorAll("a")) {
    link.setAttribute("target", "_blank");
    link.setAttribute("rel", "noopener noreferrer");
  }
  return parsed.body.innerHTML;
}

export async function wordDocumentHtml(arrayBuffer: ArrayBuffer): Promise<string> {
  const { convertToHtml } = await import("mammoth");
  const result = await convertToHtml({ arrayBuffer });
  return sanitizeWordHtml(result.value);
}

export async function deliverResourceFile(blob: Blob, filename: string): Promise<void> {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: filename });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
    }
  }
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 30_000);
}
