import { supabaseAdmin } from "@/integrations/supabase/client.server";
import type { Database } from "@/integrations/supabase/types";
import { DEMO_ACCOUNTS } from "./demo-accounts";
import type { Disposition, LeadStatus } from "./crm";

type LeadInsert = Database["public"]["Tables"]["leads"]["Insert"];
type CallInsert = Database["public"]["Tables"]["calls"]["Insert"];

const TEAM = [
  { email: "priya.nair@pulsedial.demo", name: "Priya Nair" },
  { email: "marcus.bell@pulsedial.demo", name: "Marcus Bell" },
  { email: "elena.ortiz@pulsedial.demo", name: "Elena Ortiz" },
];

const FIRST = [
  "Olivia",
  "Liam",
  "Ava",
  "Noah",
  "Sophia",
  "Ethan",
  "Mia",
  "Lucas",
  "Amelia",
  "Mason",
  "Harper",
  "Logan",
  "Ella",
  "James",
  "Chloe",
  "Aiden",
  "Grace",
  "Daniel",
  "Zoe",
  "Henry",
  "Nora",
  "Samuel",
  "Leah",
  "David",
];
const LAST = [
  "Walsh",
  "Kim",
  "Patel",
  "Nguyen",
  "Fischer",
  "Okafor",
  "Lindqvist",
  "Moreau",
  "Haddad",
  "Silva",
  "Brennan",
  "Tanaka",
  "Kowalski",
  "Rossi",
  "Adeyemi",
  "Larsen",
  "Cohen",
  "Murphy",
  "Duarte",
  "Weber",
];
const SAAS_CO = [
  "Northwind Cloud",
  "Brightlane",
  "Stackmesh",
  "Cobalt Analytics",
  "Helix Systems",
  "Quanta Ops",
  "Orbital HR",
  "Lumen Data",
  "Vantage Suite",
  "Pinecrest Software",
  "Arcadia Labs",
  "Meridian IO",
];
const FIN_CO = [
  "Ledgerly",
  "Coinpath",
  "Fernpay",
  "Tallymint",
  "Vaultline",
  "Payloom",
  "Crestfund",
  "Quidd",
  "Brixa Capital",
  "Settle.ai",
  "Kitepay",
  "Numa Bank",
];
const SAAS_TITLES = [
  "VP of Sales",
  "Head of Revenue Operations",
  "CTO",
  "Director of IT",
  "Chief Revenue Officer",
  "VP Engineering",
  "Head of Procurement",
];
const FIN_TITLES = ["Founder & CEO", "Co-founder", "COO", "Head of Growth", "CFO", "Founder"];
const NOTES = [
  "Asked for a deck by email.",
  "Good conversation, evaluating vendors in Q1.",
  "Gatekeeper answered, try direct line.",
  "Not the right person, referred to RevOps.",
  "Left voicemail with value prop.",
  "Booked 30-min discovery call.",
  "Requested no further calls.",
  "Budget frozen until next year.",
];

function rng(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return s / 4_294_967_296;
  };
}

async function ensureUser(
  email: string,
  password: string,
  name: string,
  title: string,
): Promise<string> {
  const { data: existing } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("email", email)
    .maybeSingle();
  if (existing !== null) {
    return existing.id;
  }
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: name, title },
  });
  if (error !== null) {
    throw new Error(`Could not create demo user: ${error.message}`);
  }
  return data.user.id;
}

export async function seedDemoWorkspace(): Promise<void> {
  const { data: seeded } = await supabaseAdmin
    .from("profiles")
    .select("id")
    .eq("email", DEMO_ACCOUNTS.admin.email)
    .maybeSingle();
  const { count } = await supabaseAdmin
    .from("campaigns")
    .select("id", { count: "exact", head: true });
  if (seeded !== null && (count ?? 0) > 0) {
    return;
  }

  const adminId = await ensureUser(
    DEMO_ACCOUNTS.admin.email,
    DEMO_ACCOUNTS.admin.password,
    DEMO_ACCOUNTS.admin.name,
    "Operations Director",
  );
  await supabaseAdmin
    .from("user_roles")
    .upsert({ user_id: adminId, role: "admin" }, { onConflict: "user_id,role" });
  await supabaseAdmin.from("user_roles").delete().eq("user_id", adminId).eq("role", "bdr");

  const jordan = await ensureUser(
    DEMO_ACCOUNTS.bdr.email,
    DEMO_ACCOUNTS.bdr.password,
    DEMO_ACCOUNTS.bdr.name,
    "Sales Executive",
  );
  const team: Array<string> = [jordan];
  const others = await Promise.all(
    TEAM.map((t) => ensureUser(t.email, `${crypto.randomUUID()}Aa1!`, t.name, "Sales Executive")),
  );
  team.push(...others);

  if ((count ?? 0) > 0) {
    return;
  }

  const { data: campaigns, error: cErr } = await supabaseAdmin
    .from("campaigns")
    .insert([
      {
        name: "Q4 Enterprise SaaS",
        description: "Revenue and IT leaders at 500+ employee SaaS companies.",
        status: "active",
      },
      {
        name: "FinTech Founders Outreach",
        description: "Seed to Series B fintech founders and operators.",
        status: "active",
      },
    ])
    .select("id, name");
  if (cErr !== null || campaigns.length < 2) {
    throw new Error("Could not create demo campaigns");
  }
  const saas = campaigns[0];
  const fin = campaigns[1];
  if (saas === undefined || fin === undefined) {
    throw new Error("Could not create demo campaigns");
  }

  const rand = rng(42);
  const pick = <T>(list: ReadonlyArray<T>): T => {
    const item = list[Math.floor(rand() * list.length)];
    if (item === undefined) {
      throw new Error("empty list");
    }
    return item;
  };
  const statusPool: Array<LeadStatus> = [
    "new",
    "new",
    "new",
    "new",
    "contacted",
    "callback",
    "voicemail",
    "interested",
    "meeting_booked",
    "not_interested",
    "lost",
    "dnc",
  ];

  const leadRows: Array<LeadInsert> = [];
  for (let i = 0; i < 76; i += 1) {
    const isSaas = i % 2 === 0;
    const first = pick(FIRST);
    const last = pick(LAST);
    const company = isSaas ? pick(SAAS_CO) : pick(FIN_CO);
    const status = pick(statusPool);
    const assignee = i < 64 ? team[i % team.length] : null;
    // A few leads arrive incomplete so BDRs must research them before dialing.
    const missingTitle = i % 9 === 3;
    const missingLinkedIn = i % 7 === 5;
    leadRows.push({
      campaign_id: isSaas ? saas.id : fin.id,
      assigned_to: assignee ?? null,
      first_name: first,
      last_name: i % 17 === 8 ? "" : last,
      job_title: missingTitle ? "" : isSaas ? pick(SAAS_TITLES) : pick(FIN_TITLES),
      linkedin_url: missingLinkedIn
        ? ""
        : `https://www.linkedin.com/in/${first.toLowerCase()}-${last.toLowerCase()}-${100 + i}`,
      company,
      phone: `+1 (${200 + Math.floor(rand() * 700)}) 555-${String(1000 + Math.floor(rand() * 8999)).slice(0, 4)}`,
      email: `${first.toLowerCase()}.${last.toLowerCase()}@${company.toLowerCase().replaceAll(/[^a-z]/gu, "")}.com`,
      status,
      is_dnc: status === "dnc",
      notes: status === "new" ? "" : pick(NOTES),
      callback_at:
        status === "callback"
          ? new Date(Date.now() + Math.floor(rand() * 3 * 86_400_000)).toISOString()
          : null,
    });
  }
  const { data: leads, error: lErr } = await supabaseAdmin
    .from("leads")
    .insert(leadRows)
    .select("id, campaign_id, assigned_to, status, phone");
  if (lErr !== null) {
    throw new Error("Could not create demo leads");
  }

  const dispositionFor: Partial<Record<LeadStatus, Disposition>> = {
    meeting_booked: "meeting_booked",
    callback: "callback_requested",
    voicemail: "voicemail",
    not_interested: "not_interested",
    lost: "lead_lost",
    dnc: "dnc",
    contacted: "callback_requested",
    interested: "callback_requested",
  };
  const calls: Array<CallInsert> = [];
  const now = Date.now();
  for (const lead of leads) {
    if (lead.assigned_to === null || lead.status === "new") {
      continue;
    }
    const attempts = 1 + Math.floor(rand() * 3);
    for (let a = 0; a < attempts; a += 1) {
      const isLast = a === attempts - 1;
      const finalDisp = dispositionFor[lead.status] ?? "voicemail";
      const disposition: Disposition = isLast ? finalDisp : "voicemail";
      const connected = disposition !== "voicemail";
      const talk = connected ? 40 + Math.floor(rand() * 420) : 15 + Math.floor(rand() * 25);
      const start = now - Math.floor(rand() * 13 * 86_400_000) - 3_600_000;
      const startHour = new Date(start);
      startHour.setUTCHours(14 + Math.floor(rand() * 8));
      const started = startHour.getTime();
      calls.push({
        lead_id: lead.id,
        user_id: lead.assigned_to,
        campaign_id: lead.campaign_id,
        phone: lead.phone,
        status: "completed",
        connected,
        started_at: new Date(started).toISOString(),
        connected_at: new Date(started + 8000).toISOString(),
        ended_at: new Date(started + 8000 + talk * 1000).toISOString(),
        talk_seconds: talk,
        recording_seconds: talk,
        disposition,
        notes: pick(NOTES),
      });
    }
  }
  // The insert guard requires complete prospect data, so history exists only for complete leads.
  const { data: completeLeads } = await supabaseAdmin
    .from("leads")
    .select("id")
    .neq("first_name", "")
    .neq("last_name", "")
    .neq("job_title", "")
    .neq("linkedin_url", "");
  const completeIds = new Set((completeLeads ?? []).map((l) => l.id));
  const callRows = calls.filter((c) => completeIds.has(c.lead_id));
  // DNC leads need the override flag set to pass the insert guard.
  for (const c of callRows) {
    if (c.disposition === "dnc") {
      c.dnc_override = true;
    }
  }
  const sorted = callRows.toSorted((x, y) =>
    String(x.started_at).localeCompare(String(y.started_at)),
  );
  const chunks: Array<typeof sorted> = [];
  for (let i = 0; i < sorted.length; i += 50) {
    chunks.push(sorted.slice(i, i + 50));
  }
  const inserts = await Promise.all(
    chunks.map((chunk) => supabaseAdmin.from("calls").insert(chunk)),
  );
  const failed = inserts.find((r) => r.error !== null);
  if (failed !== undefined && failed.error !== null) {
    throw new Error(`Could not create demo calls: ${failed.error.message}`);
  }
  await Promise.all(
    leads.map(async (lead) => {
      const last = sorted.findLast((c) => c.lead_id === lead.id);
      if (last === undefined) {
        return;
      }
      await supabaseAdmin
        .from("leads")
        .update({ last_called_at: last.ended_at ?? null })
        .eq("id", lead.id);
    }),
  );

  // Attendance history: last 6 weekdays for each BDR, plus today's live state.
  const shiftRows: Array<Database["public"]["Tables"]["shifts"]["Insert"]> = [];
  for (const userId of team) {
    for (let d = 1; d <= 6; d += 1) {
      const day = new Date(now - d * 86_400_000);
      day.setUTCHours(13, Math.floor(rand() * 30), 0, 0);
      const out = new Date(day.getTime() + (7.5 + rand()) * 3_600_000);
      shiftRows.push({
        user_id: userId,
        clock_in: day.toISOString(),
        clock_out: out.toISOString(),
      });
    }
  }
  const { data: pastShifts } = await supabaseAdmin
    .from("shifts")
    .insert(shiftRows)
    .select("id, user_id, clock_in");
  const breakRows: Array<Database["public"]["Tables"]["breaks"]["Insert"]> = [];
  for (const s of pastShifts ?? []) {
    const lunch = new Date(new Date(s.clock_in).getTime() + 4 * 3_600_000);
    breakRows.push({
      shift_id: s.id,
      user_id: s.user_id,
      kind: "lunch",
      started_at: lunch.toISOString(),
      ended_at: new Date(lunch.getTime() + 30 * 60_000).toISOString(),
    });
    const rest = new Date(new Date(s.clock_in).getTime() + 2 * 3_600_000);
    breakRows.push({
      shift_id: s.id,
      user_id: s.user_id,
      kind: "rest",
      started_at: rest.toISOString(),
      ended_at: new Date(rest.getTime() + 10 * 60_000).toISOString(),
    });
  }

  const [, priya, marcus, elena] = team;
  if (priya !== undefined && marcus !== undefined && elena !== undefined) {
    const today = await supabaseAdmin
      .from("shifts")
      .insert([
        { user_id: priya, clock_in: new Date(now - 3.2 * 3_600_000).toISOString() },
        { user_id: marcus, clock_in: new Date(now - 4.6 * 3_600_000).toISOString() },
        {
          user_id: elena,
          clock_in: new Date(now - 9 * 3_600_000).toISOString(),
          clock_out: new Date(now - 0.5 * 3_600_000).toISOString(),
        },
      ])
      .select("id, user_id");
    const marcusShift = (today.data ?? []).find((s) => s.user_id === marcus);
    if (marcusShift !== undefined) {
      breakRows.push({
        shift_id: marcusShift.id,
        user_id: marcus,
        kind: "lunch",
        started_at: new Date(now - 12 * 60_000).toISOString(),
      });
    }
    await supabaseAdmin
      .from("profiles")
      .update({ status: "available", status_since: new Date(now - 6 * 60_000).toISOString() })
      .eq("id", priya);
    await supabaseAdmin
      .from("profiles")
      .update({ status: "on_break", status_since: new Date(now - 12 * 60_000).toISOString() })
      .eq("id", marcus);
  }
  await supabaseAdmin.from("breaks").insert(breakRows);
}
