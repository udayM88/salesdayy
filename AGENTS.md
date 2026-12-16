<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Linting

The `lint` script runs ESLint, then Oxlint with the strict rule set in
`tools/oxlint/strict.ts`, which `oxlint.config.ts` loads. Run it after
changing code and fix each finding in the code: do not disable a rule, add an
ignore, or add a cast to make it pass. The set is stricter than a usual React
setup: no `as` casts, `any` or `console`; named imports, not `import * as`;
return types on exports; braces on every `if`; explicit conditions
(`value !== null`, not `value`). Some rules read types, so fix type errors
first. `oxlint.config.ts` turns off the rules the starter files and
`src/components/ui/` break as shipped: add nothing to those lists. Oxlint
skips the files Lovable Cloud and Lovable Auth generate under
`src/integrations/`. Both tools skip the Lovable Emails files
(`src/routes/lovable/email/`, `src/routes/email/unsubscribe.ts`,
`src/lib/email-templates/`), companion apps (`expo/`, `mobile/`, `desktop/`),
`.lovable/` and agent tooling folders. The script reports ESLint errors only;
formatting is a warning, which `bunx eslint .` shows and `bunx eslint --fix .`
applies. Oxlint runs only after ESLint passes. When Lovable reports a `lint`
build error, that is this script failing after your last edit. The rules
belong to this project, so change one only when the user asks for a different
standard. Only Oxlint loads `tools/oxlint/`, `@cloudflare/oxlint-config`,
`@oxlint/plugins` and `oxlint-tsgolint`, so keep them even when a tool reports
them unused.

## CRM data access
- Pages read and write CRM tables from the browser through the Supabase client; row-level security (admin via has_role, BDR via assigned_to/user_id) is the access boundary, so every new table needs matching policies.
- Dial-queue ordering and batch splitting live in src/lib/queue.ts with tests in src/test/queue.test.ts, so the rules stay testable outside the UI.

## Call intelligence
- Call reviews use private call-id-scoped storage and call ownership/admin RLS; authenticated server functions authorize through the caller before service-managed AI writes, preventing forged ratings.
- Transcription and auditing run in separate atomically locked stages after recorded wrap-up, with user-triggered recovery and preserve saved transcripts on failure; simulated dialer tones must never produce invented transcripts or scores.
- Call-review scoring and export formatting stay in client-safe modules with unit tests; AI calls use the generated gateway contracts on the server.
- Generate gateway model declarations in `.lovable/ai-gateway` and include them in TypeScript; vendor-generated declarations remain unmodified and outside handwritten-code linting.

## Telephony
- Browser telephony lives in sip-phone.tsx using SIP.js; softphone.tsx owns CRM state so provider answer/end events follow the same validation, logging and wrap-up workflow as simulated calls. SIP passwords remain browser-only, with non-secret connection settings in per-user local storage.

## Calling playbooks
- Voicemail recordings are private owner-scoped files; only admins publish team-shared recordings and battlecards, with permissions enforced by RLS rather than page controls.
- In-call coaching synthesizes advice from agent-entered remarks and the team playbook through authenticated server functions; it never claims automatic listening or voicemail delivery without a telephony connection.
- Simulated voicemail previews retain mandatory call wrap-up; the softphone overlays narrow screens so calling tools cannot push page content beyond the viewport.

## Team and campaign resources
- Admin invitations use authenticated server functions and email links; passwords are never collected by admins, while app roles remain protected in user_roles.
- Campaign scripts and collateral use private campaign-scoped storage and RLS; Word HTML is sanitized before rendering, and private broadcast topics only prompt resource refetches.

## Research and quality review
- Research intake saves incomplete contacts centrally; prospect validation gates completed wrap-up, not initial dialing, so research is not lost before enrichment.
- Converted completed calls create call-scoped quality submissions via a database trigger; admin-only decisions and approval-before-delivery are enforced in the database.
- Full contact exports page by unique ID until empty, rather than exporting a capped UI list; CSV values guard spreadsheet formulas.
- Word transcript generation loads docx only on demand in the browser, keeping large document tooling outside the initial server bundle.
- Call history and saved-review reads page through unique IDs in call-history.ts, so older recordings remain accessible under row-level access rules.

## Company access
- Normalize super_admin to the admin workspace in useMe while retaining isSuperAdmin for owner-only controls, so existing admin workflows include the owner.
- has_workspace_access is a restrictive CRM/storage/realtime boundary; verified work-email ownership and super-admin roles are checked against auth users, never editable profile email or metadata.
- Preview demos are explicit temporary shared-workspace exceptions; hostname classification only controls presentation, and the owner must disable database demo access before production data or publication.
- Only the verified owner creates additional admins; existing admins can invite BDRs or bootstrap the designated owner's email invitation.

## Agent call workspace
- Unified alphabet/T9 matching lives in touch-tone.ts; call state remains in SoftphoneProvider and wrap-up uses its dedicated route so navigation cannot bypass completion.
- SIP media mixes local and remote audio in call-recorder.ts; failed uploads retain the captured blob for retry, and missing media is never labeled recorded.
- Scheduled callbacks use database claims and an app-wide browser coordinator because the SIP session cannot be operated by a server job; stale callbacks are missed, not replayed.
