# Phase 1
- [x] Private recording upload and playback for existing calls.
- [x] AI transcription and evidence-based QA ratings.
- [x] Transcript, JSON, PDF and audio downloads; admin bulk review JSON export.
- [x] Verify agent/admin access, real speech analysis, saved results, downloads and mobile layout.

Recording source: uploaded conversations; the existing simulated dialer has no real two-party audio. Timestamp playback appears only when the transcription service supplies segments.

# Phase 2
- [x] Personal/shared voicemail library with upload, preview, download and management.
- [x] Admin battlecard playbook with agent access.
- [x] AI in-call coaching from prospect remarks with saved history.
- [x] Simulated voicemail preview in dialer preserving mandatory wrap-up.
- [x] Verify agent/admin permissions and end-to-end workflows.
- [ ] Real voicemail delivery and automatic prospect listening — blocked on a connected telephony account.

# Phase 3
- [x] Provider-neutral SIP/WSS account sign-in for compatible PBX and VoIP services.
- [x] Real outbound WebRTC calls with answer/end events, microphone, mute, hold and DTMF controls.
- [x] Preserve prospect validation, DNC override, attendance gates and mandatory wrap-up on live calls.
- [ ] Verify connection validation and simulated calling; verify a live PBX call when account details are available. Validation and simulated calling passed; live registration/audio awaits a compatible account.
- [x] Add 3CX-specific connection guidance using the provider's supported browser/WebRTC provisioning path.
- [x] Add a compatibility checklist because the 3CX WSS/WebRTC configuration is unconfirmed.

Live PBX audio still requires a provider with SIP over secure WebSocket (WSS) and WebRTC. Automatic voicemail detection/delivery and live AI listening are not implied by SIP sign-in.

# Research-to-delivery workflow
- [x] BDR/admin manual prospect intake and BDR researched spreadsheet imports.
- [x] Admin quality review of converted leads with feedback and delivery-ready export.
- [x] Campaign-wise/full contact CSV exports without row truncation.
- [x] Word transcript downloads for own/admin call reviews.
- [x] Exercise intake, permissions, QA and exports; run lint and tests.

- [ ] Automatic PBX recording capture — awaiting a compatible live recording source; private upload, playback and downloads are verified.

# Team and campaign resources
- [x] Admin email invitations with Admin/BDR role assignment and first-sign-in password setup.
- [x] Private per-campaign Word calling scripts and marketing collateral with admin replace/archive controls.
- [x] Campaign dropdown and live in-app Word script viewing for agents.
- [x] Verify role permissions, document rendering, live updates, downloads and narrow-screen layout; duplicate invitations and invalid setup links are covered.
- [ ] Confirm invitation delivery and first-sign-in with a real recipient inbox.

# Company access
- [x] Restrict work accounts and invitations to thesalesbridge.com; retain preview demo controls.
- [x] Protect verified uday@thesalesbridge.com as super admin with multiple Admin/BDR invitations.
- [x] Verify access rules and preview flows, lint and tests (29 tests passed).
- [ ] Uday's invitation was accepted; awaiting mailbox verification to activate Super Admin; turn off shared demo access before publishing real company data.

# Campaign-first manual dialing
- [x] Campaign session selection, numeric dial pad and campaign-scoped name lookup.
- [x] Auto-captured phone contact intake with company validation and safe existing-contact reuse.
- [x] Lock campaign/record changes through disconnection and saved disposition; desktop/mobile browser checks and 34 tests passed.

# Connection-first agent workspace
- [ ] Unified alphabet keypad and connection-first inline contact form with full-page wrap-up.
- [ ] Personal shift dashboard and inline live campaign resources.
- [ ] Scheduled callbacks with countdown, atomic claims and missed-call recovery.
- [ ] Automatic SIP recording, private playback, admin audio downloads and agent transcript exports.
- [ ] Exercise complete workflows, tests, lint and preview checks.
- [ ] Verify real PBX audio/DTMF/recording — needs a working compatible PBX account.
