import type { Lead, LeadStatus } from "./crm";
import { QUEUE_STATUSES } from "./crm";

const ORDER: ReadonlyArray<LeadStatus> = [
  "callback",
  "new",
  "interested",
  "voicemail",
  "contacted",
];

// Leads a BDR still has to work, in dialing order: due callbacks first, then fresh, then retries.
export function dialQueue(leads: Array<Lead>, userId: string, now: number): Array<Lead> {
  return leads
    .filter(
      (l) =>
        l.assigned_to === userId &&
        !l.is_dnc &&
        QUEUE_STATUSES.includes(l.status) &&
        (l.status !== "callback" ||
          l.callback_at === null ||
          new Date(l.callback_at).getTime() <= now),
    )
    .toSorted((a, b) => {
      const r = ORDER.indexOf(a.status) - ORDER.indexOf(b.status);
      if (r !== 0) {
        return r;
      }
      const la = a.last_called_at === null ? 0 : new Date(a.last_called_at).getTime();
      const lb = b.last_called_at === null ? 0 : new Date(b.last_called_at).getTime();
      return la - lb;
    });
}

// Deals up to `size` lead ids to the chosen BDRs in turn, so each gets an even share.
export function splitBatch(
  leadIds: Array<string>,
  bdrIds: Array<string>,
  size: number,
): Map<string, Array<string>> {
  const out = new Map<string, Array<string>>(bdrIds.map((id) => [id, []]));
  if (bdrIds.length === 0) {
    return out;
  }
  leadIds.slice(0, Math.max(0, size)).forEach((leadId, i) => {
    const bdr = bdrIds[i % bdrIds.length];
    if (bdr !== undefined) {
      out.get(bdr)?.push(leadId);
    }
  });
  return out;
}
