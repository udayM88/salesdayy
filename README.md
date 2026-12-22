# SalesDay

Build a CRM + softphone dialer for a lead generation company with role-based access for BDRs and Admins, attendance tracking (Clock In/Out/Break), campaign lead batch assignment, an in-browser dialer with strict prospect data entry validation before calling, call dispositions, recordings, and an admin analytics dashboard.

Locked:
- Attendance & Shift Tracking: Explicit Clock In, Clock Out, and Break (Lunch, Rest Break) action buttons in the navigation bar/header for BDRs that record live shift duration and status; an Attendance & Activity log view for Admins showing active, on-break, and logged-out BDRs with shift hours.
- Lead Distribution & Campaigns: Campaigns managed by Admins; Admins can manually assign batches of leads to specific BDRs or reassign them between agents.
- Mandatory Dialer Prospect Validation: When a BDR is on the dialer page or opening the softphone widget, they must provide or verify First Name, Last Name, Job Title (JT), and LinkedIn profile URL of the prospect to build the company database. If any of these four fields are empty, the call action is blocked with clear validation feedback.
- In-browser Softphone & Dispositions: Integrated softphone dialer with click-to-call, active call timer, mute, hold, end call, and key pad. Once a call wraps, the BDR is required to log a disposition code (Interested / Meeting Booked, Lead Lost, DNC, Voicemail, Not Interested, Callback Requested) with notes before moving to the next lead.
- DNC Enforcement: Leads marked DNC display a prominent warning banner with an explicit manual override confirmation before any dialer action can proceed.
- Lead Intake: CSV / Excel upload for Admins to import lead lists into campaigns, plus quick manual lead creation.
- Admin Monitoring & Analytics: Comprehensive dashboard with team KPIs (calls made, connect rate, average talk time per BDR, disposition distribution charts, live agent statuses), plus campaign performance analytics.
- Telephony Readiness: Architecture designed for WebRTC (Twilio Voice integration ready), with interactive audio simulation for browser testing, call recording log player, and supervisor live monitoring / whisper / barge-in tabs.

Open:
- Complete database schema with Supabase/Lovable Cloud for user profiles (roles: admin, bdr), attendance shifts, campaigns, leads, call logs, dispositions, and notes.
- Role switcher / easy demo login toggle between "Admin (Operations Director)" and "BDR (Sales Executive)" so both perspectives can be tested immediately.
- Rich initial data with sample campaigns ("Q4 Enterprise SaaS", "FinTech Founders Outreach"), leads across various statuses, call logs with simulated recording playback, and attendance logs.
- Polished, professional SaaS CRM UI with high-density lead tables, Kanban/pipeline view, quick search, status filtering, and a persistent softphone dialer drawer.

build a real working app, not a clickable prototype; before building, walk through each flow as its user would and design what the product needs end to end: the steps a flow needs to finish and how the app responds to what the user does, including the moments its users will actually run into, like waiting on something or finding nothing yet. Add nothing a user of this product would never meet, and keep an app the user wants simple, simple. Never leave a step the product's core flows need as 'coming soon'.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://salesdayy.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/00b0b074-edd7-417e-a5d9-1ecc528e2241).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
