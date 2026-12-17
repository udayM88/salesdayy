# Custom operations, Quality and attendance

## 1. Customizable 360-degree Dashboard

- Keep `/dashboard` role-aware, but replace its fixed cards with a widget-based dashboard for admins and BDRs.
- Add a Customize mode where each person can add, remove, reorder and resize widgets, then save a personal layout. Include undo while editing, Reset to role default, and accessible move/resize controls in addition to dragging.
- Let the super admin publish separate default layouts for admins and BDRs. Existing personal layouts remain intact when a default changes; Reset to default adopts the latest shared version.
- Give admins a shared filter bar for Today, 7 days, 30 days, custom dates, campaign and BDR. Save filters in the URL so a dashboard view can be bookmarked or shared.
- Admin widget catalog:
  - Live BDR states: available, on call/wrap-up, on break, clocked out, suspended.
  - Attendance: clock-ins, lateness, working time, break time and current shift progress.
  - Calling: calls, connections, connect rate, talk time, average talk time, dispositions, meetings and DNC overrides.
  - Data activity: contacts researched/imported, untouched contacts and assignments by campaign/BDR.
  - Callbacks: scheduled, completed, due soon and missed, including missed reasons.
  - Quality: pending reviews, approved, campaign-qualified, disqualified and delivered leads; AI versus human ratings.
  - Recordings and AI: ready, processing, failed uploads, missing recordings and failed analysis.
  - Campaign comparisons, BDR leaderboard and a recent business-activity timeline covering attendance, research, calls, outcomes, callbacks and quality decisions—not mouse movements.
- BDR widget catalog covers their own shift, calls, dispositions, callbacks, contacts, conversion/quality feedback, recording/AI status and campaign performance. Agents never receive other agents’ private data.
- Each widget gets loading, no-data, no-matching-filter and retry states. Live clocks and status widgets update without a page reload; historical charts use the selected range.

## 2. Team access lifecycle and shift assignment

- Retain company-domain invitations and current role rules: the super admin can create admins and BDRs; other admins can create BDRs only.
- Add a separate account-access state—Active, Suspended or Former user—so it is not confused with Available, On break or On call attendance states.
- Match management permissions to invitations: the super admin can suspend/delete admins and BDRs; admins can suspend/delete BDRs. Nobody can suspend or delete themselves or Uday’s protected super-admin account.
- Suspension immediately blocks CRM data and authenticated server-function access, prevents new sign-in, and shows a clear suspension message. Reactivation restores the previous role and assignments.
- Deletion is a confirmed soft deletion, not erasure:
  - Show the user’s active assigned-contact count and require a choice to reassign that queue to another BDR or leave it unassigned.
  - Remove sign-in access and mark the account Former user.
  - Preserve leads, calls, recordings, transcripts, quality reviews, shifts and breaks for auditing; display “Former user · [name]” throughout history.
- Add Manage shift in Team and Attendance. Admins assign each BDR’s working days, expected start/end time and effective date. Changing a future schedule does not rewrite historical lateness.

## 3. Data / My Data and exports

- Rename visible navigation and page titles to Data for admins and My Data for BDRs. Preserve the existing `/leads` address and bookmarks.
- Remove Add researched contact from admin actions. BDRs retain manual research capture and spreadsheet import; admins retain campaign audience import and assignment.
- Move the existing lead-quality dialog out of Data into the new Quality page.
- Replace the two fixed export buttons with one Export dialog containing:
  - All campaigns or one selected campaign.
  - Start and end dates, applied to contact creation date and labeled explicitly.
  - CSV format, with a matching-count preview and a clear no-results state.
- Export every matching contact, not only the visible page, using paginated reads. Include campaign and assigned-BDR names, quality state and scheduled-callback details alongside the existing contact fields.
- Put search, campaign, status, owner, callback filter and pagination in the URL.

## 4. Unified Quality workspace

- Create a `/quality` page and redirect the old `/calls` address. Rename Calls & Recordings / My Calls navigation to Quality / My Quality.
- Merge call history, automatic recordings, transcripts, AI audits and converted-lead quality checks into one workspace.
- Provide campaign, BDR, date-range, disposition, recording state, AI-analysis state and quality-state filters in the URL. Keep agents scoped to their own calls.
- Use side tabs with counts: Needs review, Approved, Qualified for campaign, Disqualified and Delivered. Returned submissions remain in Needs review with their feedback visible.
- Opening a call shows its prospect and campaign details, notes, synchronized recording/transcript player, complete AI scorecard and a separate Human rating panel.
- Admins can rate 1–5 stars, leave quality feedback and choose:
  - Approve: all checks passed and the lead is client-ready.
  - Qualified for campaign: client-deliverable even though the agent did not complete every check; feedback records the gaps.
  - Disqualify: rejected for client delivery; a reason is required.
- Approved and Qualified for campaign leads remain visibly separate. Both can later be marked Delivered, with the original route retained in exports and history.
- BDRs can listen to their own recordings, view AI and human ratings and feedback, and download Word/TXT transcripts. They still receive no audio-download control. Admins can download audio and Word/TXT transcripts from the same review view.
- Preserve honest empty states for unanswered/simulated calls without media and for pending or failed AI analysis; human decisions never fabricate a transcript or AI score.

## 5. Attendance reporting and exports

- Add Day, Month and Custom range views, defaulting to Today, with BDR and campaign-independent attendance filters kept in the URL.
- Use Asia/Kolkata for all dates, month boundaries, assigned shift times, displayed times and exports, regardless of the viewer’s device timezone.
- Show one row per BDR per scheduled workday, with expandable shift/break details:
  - BDR name, scheduled shift, first clock-in and last clock-out.
  - Green On time dot when the first clock-in is at or before the assigned start; red Late dot with minutes late when after it.
  - Neutral No shift assigned, Not clocked in and Absent states rather than misleading late indicators.
  - Total working time excluding breaks, break count and total break time. Today’s open shift and open break continue ticking.
- Calculate multi-shift days and overnight shifts consistently against the scheduled workday; historical rows retain the schedule that applied at the time.
- Export the exact filtered report as CSV and Excel, including all columns above, late minutes and India-time labels. Export all matching rows and report failure before creating a file.

## Technical implementation

- Add database support for saved dashboard layouts, super-admin role defaults, admin-assigned shift schedules, account-access lifecycle and a trigger-written business-activity feed.
- Extend lead-quality reviews with a 1–5 human rating and the new qualified/disqualified states. Preserve existing reviews and enforce decision, feedback, reviewer and timestamp rules in the database; AI fields remain service-managed.
- Update the workspace-access function so suspended/former users fail every restrictive CRM, storage and realtime policy. Check workspace access inside authenticated server functions as well as verifying the caller’s token.
- Use owner/admin RLS for activity, schedules and quality data; personal layouts are owner-writable, while shared defaults are super-admin-writable. Add indexes for user/date, campaign/date and quality-state queries.
- Replace capped browser-side dashboard calculations with security-invoker database aggregates over all matching rows. Keep full exports paginated and formula-injection-safe.
- Build in order: access/schema foundations; dashboard engine and widgets; Team lifecycle and schedules; Data exports; Quality workflow; Attendance reports and exports.
- Add unit tests for dashboard layout validation, role permissions, soft-delete history preservation, quality transitions/rating bounds, India-time shift boundaries/lateness and filtered exports.
- Browser-check super-admin defaults and personal layouts, BDR privacy, suspension/deletion behavior, admin research-control removal, Quality decisions and downloads, and attendance filters plus real CSV/Excel downloads at desktop and narrow-screen sizes.
