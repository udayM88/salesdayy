// Presentation only; database policies remain the authorization boundary.
export function isPreviewHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (host === "localhost" || host === "127.0.0.1") {
    return true;
  }
  const supportedSuffix = [".lovable.app", ".gpt-eng.com", ".gptengineer.run"].some((suffix) =>
    host.endsWith(suffix),
  );
  const firstLabel = host.split(".")[0] ?? "";
  return (
    supportedSuffix &&
    /^(?:(?:id-preview|preview)(?:-[a-z0-9]+)?--.+|project--.+-dev|live--[0-9a-f-]{36}(?:-thr[_-][a-z0-9]+)?)$/u.test(
      firstLabel,
    )
  );
}
