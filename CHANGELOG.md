# Changelog

## 0.1.17 — 2026-12-25

- Kept the route wrapper mounted during navigation and replaced the 320ms full-page fade with a subtle 140ms entrance that leaves content visible.
- Isolated the live call timer so its half-second ticks do not re-render the shared softphone context and other screens, and it runs only during ringing or live calls.
- Preload routes on navigation intent and reuse recently fetched campaign and contact data while retaining mutation invalidation and live polling.
- Load Excel import/export and PDF generation libraries only when those actions are requested, with loading and error handling.

## 0.1.16 — 2026-12-25

- Replaced the flat shift summary with colored KPIs, real call-activity charts, a work and break donut, and a filterable break timeline.
- Added recent-shift selection, refresh, live polling and user-scoped paginated call data for consistent chart and KPI totals.
- Bound break totals to the selected shift and counted overlapping breaks once; retained saved durations and flagged shifts longer than 24 hours.

## 0.1.15 — 2026-12-24

- Unified keypad, typed-number and Enter submission through the same asynchronous call flow, with visible loading and failure states.
- Added international prefix, delete and clear controls, physical keyboard digit support, and visible clock-in or PBX blocking reasons.
- Clear entered numbers only after the call starts successfully and retain CRM validation and wrap-up protections.
- Standardized shared button, input, select and textarea sizes, corners, focus indicators and border treatments across the app.

## 0.1.14 — 2026-12-24

- Restyled the calling workspace with an aqua canvas, blue dial pad, contact avatars and semantic status colors inspired by the supplied reference.
- Added an interactive contact directory filter, queue counts, loading skeletons and retry actions using existing UI components and CRM data.
- Refined call controls, recording status, contact details and wrap-up layout while preserving calling and validation behavior.
- Used container queries so the same calling components fit both the desktop workspace and narrow softphone panel.

## 0.1.13 — 2026-12-23

- Removed glass boxes, shadows, and the white wash from the login image.
- Placed the logo and slogan directly over the photo with readable white text.

## 0.1.12 — 2026-12-23

- Removed login wallpaper hover zoom and matched the image and frame to a responsive square.
- Preserved the original warm desk scene in a square asset without cropping the objects.
- Kept the visual within the desktop viewport and allowed the login form to scroll independently without clipping its top.

## 0.1.11 — 2026-12-23

- Refined the login visual panel with inset spacing, visible border, rounded corners, and soft depth.
- Added a restrained image hover transition while respecting reduced-motion preferences.

## 0.1.10 — 2026-12-23

- Added smooth transitions for route changes, tabs, dialogs, popovers, and the softphone panel.
- Added animated softphone close behavior with pointer and accessibility state preserved while hidden.

## 0.1.9 — 2026-12-23

- Added library-based KPI cards, avatars, progress indicators, and activity icons to the dashboard.
- Added an interactive disposition donut/bar toggle with selectable legend items.
- Added campaign connect-rate progress and richer live agent rows using the existing Supabase snapshot.

## 0.1.8 — 2026-12-23

- Added a polished workspace loading screen with skeleton layout and progress feedback.
- Added smooth route-level screen transitions while preserving query and form state on the current page.

## 0.1.7 — 2026-12-23

- Refined the shared visual system with a quieter workspace canvas, stronger page hierarchy, and consistent surface depth.
- Improved button, input, card, focus, selection, and reduced-motion behavior across the CRM.
- Added semantic dashboard metric tones so color communicates state instead of decoration.

## 0.1.6 — 2026-12-23

- Added a persistent collapsible desktop sidebar with icon tooltips and clearer active navigation.
- Added a searchable page switcher in the header with Ctrl+K keyboard access.
- Added live event-type filtering to the dashboard activity feed.

## 0.1.5 — 2026-12-23

- Gave Admin and BDR dashboards a stronger visual hierarchy, colored live metrics, and responsive filter layout.
- Added data-driven Recharts outcome and campaign views with tooltips and a chart/table switch.
- Replaced native dashboard dragging with dnd-kit sorting while keeping accessible move controls.
- Unified Radix select styling and added skeletons to attendance, activity, and shift states.

## 0.1.4 — 2026-12-23

- Sign in to existing demo accounts before attempting server-side setup, so local preview works without a service role key.
- Show actionable demo access and connection errors, and always release the loading state.
- Use a clipboard utility with browser fallback for the demo credential copy buttons.

## 0.1.3 — 2026-12-23

- Showed preview demo email and password for each role on the sign-in page.
- Added separate copy buttons for email and password while keeping one-click demo sign-in.
- Allowed preview demo credentials to be entered in the sign-in form after preparing the demo workspace.

## 0.1.2 — 2026-12-23

- Added responsive Radix Sheet navigation, avatar, and scrollable sidebar.
- Replaced campaign, schedule, quality view, and disposition controls with Radix components.
- Applied consistent typography and spacing across the CRM and added dashboard loading skeletons.

## 0.1.1 — 2026-12-23

- Added Radix UI password visibility and preview login controls to the sign-in page.
- Kept the login updates in the existing Lovable-connected Git repository.

## 0.1.0 — 2026-12-23

- Refreshed the sign-in page with a generated sales desk image and a more focused layout.
- Added the Manrope font to the sign-in page and improved form spacing and mobile presentation.
- Started version tracking with this changelog and Git history.
