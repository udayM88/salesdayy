export type DemoRole = "admin" | "bdr";

export const DEMO_ACCOUNTS: Record<
  DemoRole,
  { email: string; password: string; label: string; name: string }
> = {
  admin: {
    email: "maya.chen@pulsedial.demo",
    password: "PulseDial-Admin-2026",
    label: "Admin (Operations Director)",
    name: "Maya Chen",
  },
  bdr: {
    email: "jordan.reyes@pulsedial.demo",
    password: "PulseDial-BDR-2026",
    label: "BDR (Sales Executive)",
    name: "Jordan Reyes",
  },
};
