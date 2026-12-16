# Dialer, agent dashboard, scheduled callbacks and automatic recordings

## Current state to change

The app already has campaign-first dialing, a softphone prospect form, callback timestamps, an admin-only Dashboard, live campaign resources and call reviews. Dial-by-name is currently a separate tab, prospect details are required before dialing, wrap-up stays inside the softphone, BDRs have no Dashboard navigation item, and recordings are uploaded manually from My Calls.

## 1. One keypad for numbers, names and touch tones

- Replace the Dial number / Dial by name tabs with one keypad and one Number or name entry field.
- Show telephone alphabet labels on the keys: 2 ABC, 3 DEF, 4 GHI, 5 JKL, 6 MNO, 7 PQRS, 8 TUV and 9 WXYZ, alongside 1, 0, *, # and +.
- Before a call, match the active campaign’s assigned contacts by phone number, typed name and T9 numeric key sequence. Selecting a directory match fills the contact’s stored number; entering an unknown number starts a new contact in the active campaign.
- During a live PBX call, use the same keypad to send real DTMF tones and display the digits entered. Keep mute, hold and end-call controls together.
- Preserve DNC warnings and explicit override confirmation. Never auto-dial a DNC contact.

## 2. Connection-first contact capture and full-page wrap-up

- Keep campaign selection at the top of Dialer. Remove Calls today, Connected, Connect rate, Avg talk and Meetings booked from this page.
- Make the main Dialer workspace contain the unified keypad, call status and controls, and the prospect contact form. Move the existing queue and callback management into My Leads rather than duplicating them here.
- When Call is pressed, validate the campaign, number, attendance, PBX/simulation state and DNC override, then immediately create/find the contact and begin connecting. Do not wait for the five prospect fields.
- Open the contact form as soon as connection starts, with the dialed phone number and campaign already filled. The agent enters only First Name, Last Name, Job Title, Company Name and LinkedIn Profile URL; existing contacts remain pre-filled.
- Auto-save prospect edits with visible Saving, Saved and Retry states. If the prospect answers before the form is finished, the call continues and the agent can keep editing.
- When the call ends, stop the line and open a dedicated wrap-up page for that call. Show the contact form, call notes, all disposition options, callback date/time when needed, and recording upload status.
- Require valid prospect details, a disposition and notes before completing wrap-up. For real recorded calls, also require the automatic recording upload to reach Cloud or be retried successfully. Connection failures with no captured media must be identified honestly rather than given fabricated audio.
- After successful wrap-up, return to Dialer with the next eligible campaign contact ready, but do not auto-dial it. Reloading or signing out and back in must restore an unfinished wrap-up before another call can start.
- Below the dialing workspace, embed the selected campaign’s active Word script and marketing collateral using the existing live resource viewer. Keep loading, empty and failed-resource states; admin updates continue appearing without a refresh.

## 3. Agent Dashboard

- Add Dashboard to the BDR navigation and rework the existing Dashboard route into a role-aware page. BDRs see their own shift and call metrics; admins retain the current team KPIs, outcomes and leaderboard.
- Show the active shift’s Clock-in time, real-time Working time excluding breaks, total Shift elapsed time, current status, number of breaks, total break time and individual Lunch / Rest Break entries. Timers tick every second, including an open break.
- Show Calls made, Connections established, Connect rate and Average talk time for calls started in the active shift. Average talk time uses connected calls only.
- After clock-out, show the most recent shift as a finished summary. With no shift history, show a clear Clock in to begin state instead of zero-filled charts.
- Refresh call totals when a call connects or wrap-up completes, and attendance totals when clock or break actions finish. Use database aggregates for call totals so large call history does not truncate the metrics.

## 4. Scheduled calls from My Leads

- Add Schedule call to each BDR-owned contact in My Leads. The dialog collects date/time and shows the contact, phone and campaign without asking for the campaign again.
- Add a Scheduled view/filter with upcoming and missed calls, plus Reschedule, Cancel and Call now actions. Scheduling or choosing Callback Requested during wrap-up uses the same scheduling state.
- While the app is open, show a global countdown dialog 30 seconds before the scheduled time with contact, campaign and number. Include Call now, Cancel and Reschedule so an unwanted call can be stopped.
- At the scheduled time, atomically claim the callback to prevent two browser tabs dialing it, navigate to Dialer, select its campaign and contact, and start the call automatically. The contact form and normal recording/wrap-up rules then apply.
- Auto-dial only when the agent is clocked in, not on break or another call, the PBX/simulated line is ready, microphone/recording preflight passes and the contact is not DNC.
- If the app is closed, the agent is unavailable, or automatic dialing fails, mark the callback Missed with the reason. On return, show Retry and Reschedule; do not surprise-dial later.
- Use the existing callback timestamp plus explicit scheduling/claim state on the contact. Subscribe only to the signed-in agent’s callback changes so schedules stay synchronized across views and tabs.

## 5. Automatic recordings and role-based call reviews

- Remove the recording file input and Upload recording button from My Calls for every role. Lead spreadsheet import remains in My Leads, not My Calls.
- For real SIP/WebRTC calls, capture the agent microphone and remote PBX audio into one recording automatically. Start capture when call media is established, stop on termination, and show Recording, Uploading, Ready and Upload failed states.
- Upload the original recording automatically to the existing private call-recordings bucket under the call ID. Save the actual recorded duration and recording status on its review. Preserve a failed upload for retry and block the next real call until the current recording is safely stored.
- Do not invent recordings, transcripts or AI ratings for simulated calls or failed connections with no media. Their review explains why no recording exists.
- BDRs can open only their own reviews, listen through the audio player and download transcripts as Word or TXT. Hide the audio download action and the player’s download menu for BDRs.
- Admins retain access to every recording and are the only role shown an Audio download button. Existing signed-URL expiry, call ownership/admin RLS and private storage remain the access boundary.
- Once wrap-up completes and a recording is ready, automatically start transcription followed by the existing AI audit. Keep the saved audio and transcript if a later stage fails, and offer a visible retry without another upload.
- Preserve transcript search, timestamp playback, AI scorecards, admin exports and Word transcript generation. Existing recordings remain available; only new manual recording uploads are removed.

## Technical changes

1. Add an additive migration for recording status/source/error fields, callback scheduling/claim fields and their indexes. Backfill existing recording rows without changing their files.
2. Replace the pre-call prospect-field check in `guard_call_insert` with enforcement at wrap-up. Keep lead ownership, campaign consistency, DNC override and the single active/wrap-up call guarantee. Require complete prospect fields before a call can become Completed.
3. Allow the call owner to create/update recording metadata and upload only to that call’s storage prefix during Active, Wrap-up and Completed states. Keep transcript, segments, audit and analysis status service-managed.
4. Consolidate the duplicated manual pad and prospect form into shared dialer components driven by the existing softphone call state. Add a dedicated wrap-up route and navigation/recovery guards.
5. Add a browser recorder around SIP.js local and remote media streams, with supported MIME detection, microphone preflight, upload retry and cleanup. Use the original file for playback, admin download and AI transcription; handle transcription size limits without altering the stored original.
6. Add a personal shift-metrics query/function using the caller’s row-level access and a scheduled-callback coordinator under the authenticated app layout. No server cron job can operate the browser’s SIP session.
7. Update route metadata, research-form wording, navigation and generated database types alongside the workflow changes.

## Verification

- Unit-test T9/name/number matching, number normalization, wrap-up-only prospect validation, DNC restrictions, shift metric calculations, callback timing/claims and recording access decisions.
- Browser-test the complete BDR flow: select campaign, find/contact by keypad, connect, edit details while ringing/live, hang up, finish wrap-up, and advance. Verify reload recovery and mobile layout.
- Verify Dialer has no KPI cards and shows live campaign resources below it; Dashboard values change with clock, break and call actions.
- Use a controlled clock to verify the 30-second countdown, automatic call attempt, double-tab prevention, cancel/reschedule and missed-call recovery.
- Verify no manual recording upload exists, BDRs can listen and export transcripts but see no audio download, and admins can download audio. Test upload and AI failure/retry states.
- Run the existing and new tests, lint and build checks. Real PBX audio, DTMF, automatic recording and auto-dial behavior still require a final test with working PBX credentials; simulated calls will not be presented as proof of live telephony.
