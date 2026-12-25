import type { JSX } from "react";
import { useNow } from "@/hooks/use-attendance";
import { formatDuration } from "@/lib/crm";

export function CallTimer({ startedAt }: { startedAt: number | null }): JSX.Element {
  const now = useNow(500);
  const seconds = startedAt === null ? 0 : Math.max(0, Math.round((now - startedAt) / 1000));
  return <>{formatDuration(seconds)}</>;
}
