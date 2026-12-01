import { createServerFn } from "@tanstack/react-start";
import { seedDemoWorkspace } from "./demo.server";

/** Creates the demo accounts and sample data once; later calls do nothing. */
export const ensureDemoWorkspace = createServerFn({ method: "POST" }).handler(async () => {
  await seedDemoWorkspace();
  return { ok: true };
});
