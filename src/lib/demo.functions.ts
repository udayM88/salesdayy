import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { isPreviewHost } from "./preview-host";
import { seedDemoWorkspace } from "./demo.server";

/** Creates the demo accounts and sample data once; later calls do nothing. */
export const ensureDemoWorkspace = createServerFn({ method: "POST" }).handler(async () => {
  if (!isPreviewHost(new URL(getRequest().url).hostname)) {
    throw new Error("Demo setup is available only in preview.");
  }
  await seedDemoWorkspace();
  return { ok: true };
});
