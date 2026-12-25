# Campaign categories, assigned access and Quality auditing

## Confirmed decisions

- A campaign can support Appointments Generation, Lead Generation, or both. At least one category must be enabled.
- Q4 Enterprise SaaS, FinTech Founders Outreach and trianz are Appointments Generation campaigns.
- Users can belong to one or multiple campaigns. Only admins manage campaign assignments; non-admin users cannot access unassigned campaigns.
- Each call records one primary outcome. A call can count as Lead or Meeting Booked, never both.
- Quality decisions are Qualified, Qualified for campaign and Disqualified. Disqualification requires a structured reason.

## 1. Campaign setup and assignment

- Add category selection to campaign creation and editing, with visible category labels on campaign cards.
- Add Manage assigned users to each campaign, allowing admins to select multiple active BDRs, save changes and see the assigned team independently of contact-batch ownership.
- Show assigned campaigns in Team for each BDR, with an admin-managed assignment control using the same permissions and save path.
- Keep campaign membership separate from contact assignment: joining a campaign does not expose every agent's contacts or automatically distribute its audience.
- Restrict batch assignment, manual contact reassignment and former-user queue reassignment to recipients assigned to the relevant campaign. Explain when the admin must assign campaign access first.
- Preserve existing admin-assigned queues by initializing membership from existing assigned contacts. Show those memberships to admins for review; do not enroll every BDR in every campaign.
- A BDR with no assigned campaigns sees a clear instruction to contact an admin instead of an empty or unrestricted dialer.

## 2. Enforce campaign-only access throughout the CRM

- Apply membership restrictions to campaign lists, Dialer, My Data, research/import, callbacks, campaign scripts and collateral, Dashboard, My Quality, recordings, transcripts and campaign-related activity.
- Keep admins and the verified super admin able to manage and audit all campaigns under the existing company-access rules.
- Retain ownership rules inside each assigned campaign: BDRs work their assigned contacts and view their own calls and reviews, not their colleagues' private records.
- Reject an unassigned campaign supplied through a direct address or a forged save request. Do not silently switch the user to a different campaign.
- Recheck access before dialing, importing, scheduling, automatic callback dialing and authenticated call-analysis requests.
- Refresh campaign lists and clear inaccessible cached selections after assignment changes. Cancel local callback reminders for campaigns that are no longer accessible.
- Prevent an admin from removing membership while that BDR has an unfinished call in the campaign; explain that the call must disconnect and finish wrap-up first. Otherwise removal blocks further access without deleting historical records.
- Keep suspended/deleted account restrictions, DNC enforcement, required notes and prospect fields, recording recovery and mandatory wrap-up intact.

## 3. Distinct conversion outcomes and campaign identity

- Replace the combined Interested / Meeting Booked conversion label with an explicit Meeting Booked outcome and a separate Lead outcome.
- Appointments-only campaigns offer Meeting Booked; lead-only campaigns offer Lead; campaigns supporting both offer both as mutually exclusive choices. Other dispositions remain available.
- Validate the selected conversion against the campaign's enabled categories when saving, not only in the visible form.
- Save the call outcome against the campaign selected when that call began. Contact changes must not move a historical call or its quality submission into another campaign.
- Both completed conversion outcomes create a call-scoped Quality submission, without duplicate submissions when saving or retrying.
- Preserve historical appointment outcomes and reviews. Do not infer additional leads from interested contacts, uploaded contacts, AI scores or review decisions.
- Category edits affect future conversion choices and never reinterpret historical Lead or Meeting Booked outcomes. Prevent incompatible category edits while a call is unfinished.

## 4. Restore the key Dashboard KPIs

- Add prominent Meeting Booked and Lead cards to the Calling overview while preserving saved dashboard customization.
- When one campaign is selected, emphasize its enabled KPI or both KPIs if both categories are enabled. Preserve visibility of historical outcomes if a category changes later.
- All-campaign views show separate Meeting Booked and Lead totals; never combine them into one ambiguous conversion number.
- Define each KPI as the count of completed calls explicitly disposed with that outcome in the selected date range, campaign and BDR filters. Each call contributes to at most one conversion KPI.
- Quality approval/disqualification does not rewrite the agent's disposed conversion count; Quality widgets continue to report review decisions separately.
- Update campaign charts, tables, BDR summaries, leaderboard and outcome charts to distinguish meetings from leads consistently.
- Use the same India-time reporting boundaries as the existing reports. Include clear zero, loading, failed-load and no-assigned-campaign states.

## 5. Campaign-specific Quality auditing

- Make the campaign dropdown clearly labeled and prominent. Retain All campaigns for overview, but require a specific campaign before opening an audit; from All campaigns, provide an action to open the record's campaign and review it.
- Keep the selected campaign in the page address. Apply it to calls, Quality sections, counts and filtered exports, not just the visible table.
- Show the campaign and conversion outcome inside the review so the auditor always knows which campaign's result is being assessed.
- Replace the separate decision buttons with one Audit decision dropdown:
  - Qualified: all checks passed and ready for client delivery; display this label for the existing approved route.
  - Qualified for campaign: deliverable despite incomplete agent checks; require feedback describing the gaps.
  - Disqualified: not deliverable; require a disqualification reason.
- When Disqualified is selected, reveal a required reason dropdown with these exact options: Campaign Specs MisMatch, Not Interested, Pushy Call, Invalid Contact.
- Keep written feedback and the separate 1–5 star human rating. Save decision, reason, feedback, reviewer and review time together.
- Clear an unsaved disqualification reason if the auditor switches to another decision. Enforce valid reasons and decision combinations when saving.
- Display Qualified, Qualified for campaign, Disqualified and Delivered in distinct sections on the same campaign-filtered page. Preserve return-with-feedback recovery and approval-before-delivery rules.
- Show saved reasons to admins and the owning BDR, and include them in Quality and contact exports alongside campaign, outcome, AI score and human rating.
- Keep admin audio/transcript downloads and BDR listening/transcript-only access unchanged.
- Preserve old reviews without inventing disqualification reasons. If a legacy disqualified review lacks a reason, show Reason not recorded; any subsequent save of that decision requires a valid reason.

## Technical implementation

- Use additive Lovable Cloud migrations; do not rename or remove existing columns or rewrite migration history.
- Add category flags to campaigns, with safe defaults and validation that at least one category is enabled. Backfill the three named campaigns as appointments-only.
- Add a campaign membership table with campaign/user uniqueness, foreign-key indexes, own-membership reads and admin-only writes. Apply the existing workspace-access boundary to membership management.
- Tighten CRM, private-file and realtime access policies to require membership for non-admins while retaining existing record ownership. Use non-recursive membership policies and indexed user-to-campaign lookups.
- Add an explicit Lead disposition and corresponding terminal contact outcome without changing the meaning of historical meeting_booked values. Stage enum additions before dependent SQL if PostgreSQL requires separate migrations.
- Store immutable campaign identity on quality submissions, backfilled from the source call where available. Use the call's campaign rather than a contact's current assignment for historical filtering and authorization.
- Extend validation triggers for conversion-category compatibility, call/lead campaign consistency, Quality submission identity, required disqualification reasons and membership changes affecting unfinished calls.
- Keep existing approved and qualified stored review states; map approved to the visible Qualified label rather than conflating both routes. Add a nullable disqualification_reason field to the review with allowed-value validation.
- Extend security-invoker dashboard aggregates and typed results with separate completed meeting/lead totals. Update outcome validation, export formatting and all dependent display maps for the added disposition.
- Preserve the current browser CRM client and authenticated server-function authorization before privileged AI processing. No new AI model or telephony provider is needed.
- Keep report filters in the URL, query cache keys scoped to campaign/user, exports paginated and spreadsheet values formula-safe.

## Build order and verification

1. Add categories, memberships, outcome and audit-reason support; backfill historical campaign identity and preserve assigned queues.
2. Enforce membership across data, storage, realtime and authenticated operations; add admin assignment controls.
3. Update category-aware wrap-up and both conversion-submission paths.
4. Add conversion KPI cards and update campaign/BDR comparisons.
5. Finish campaign-specific auditing, decision/reason controls and exports.
6. Run strict lint, type checks and all existing tests, adding focused tests for each new business rule.

Test admin-only assignment, one/multiple/no memberships, forbidden direct access, ownership within a shared campaign, membership removal, callback access checks, one conversion per call, category-compatible outcomes, duplicate-free Quality capture, historical campaign isolation, KPI date/campaign/agent counts, required reasons and delivery transitions.

Exercise the preview as admin and BDR at desktop and narrow widths: assign campaigns, confirm hidden/forbidden unassigned campaigns and resources, complete both conversion types in a dual-category campaign, verify separate Dashboard totals, filter Quality by campaign, save each audit decision and download a filtered export. Confirm that existing appointment history and reviews remain intact.