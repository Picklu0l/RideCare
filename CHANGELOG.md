# Changelog

## 1.2.0

Reliability, scale, navigation polish, accessibility, and performance release.

### Reliability & data integrity
- Paginated all Supabase reads beyond 1,000 rows with deterministic ordering.
- Ignored seeded placeholder sender emails (`biswajitpowerhub@gmail.com` / `showroom@example.com`) and fell back cleanly to `GMAIL_USER`, with a Settings warning.
- Serialized Supabase writes, added atomic `merge_reminder_channel_log` RPC (migration 012), removed optimistic failure toasts, and added offline mutation guards.
- Merged default templates in cron, batched cron email sends, and restricted unauthenticated `GET /api/cron/daily` even in Demo Mode.
- Fixed same-origin host checks behind reverse proxies and custom bind hosts.

### UI, messaging & navigation
- Moved Settings out of the mobile bottom bar and desktop sidebar into a top-right header utility button (`44px × 44px`), giving mobile 4 clean bottom tabs.
- Added **Refresh pending messages** in Settings to re-render existing pending reminders with updated templates or links.
- Added Guided Stepper busy guards, inline English/Bengali editing, SMS part count indicators, highlight scroll-into-view, `{model}` support and bulk Skip for festival wishes, `910...` phone normalization, smart loan start dates, service date validation, and active-loan receipt selection.
- Added `/api/health` database connectivity check (`dbOk`) for Vercel keepalive and diagnostics.

### Performance, offline & accessibility
- Replaced `localStorage` offline cache with async IndexedDB (`ridecare-offline`), deferred activity log loading (`loadAllActivity()`), cached customer detail/receipt shells in the service worker, and cleared stale cache on sign-out.
- Fixed WCAG AA color contrast (`--faint`, `--muted`, WhatsApp `emerald-700`) for 100/100 Lighthouse Accessibility across pages.
- Idle-deferred & throttled background maintenance checks, memoized provider context, and painted SSR page headers early for faster cold-boot LCP.

## 1.1.0

Faster on phones, a morning check-in notification, friendlier messages, and everything added since V1.

### Speed and smoothness
- Data now loads in parallel with the daily maintenance check instead of waiting for it, so screens fill in sooner.
- Repeat opens paint instantly from the saved copy of your data while fresh data loads.
- Mark sent and Skip confirm immediately and roll back with a message if saving fails.
- Message rows no longer re-render while you type in another row; the Add Delivery form loads in the background.
- Customer rows no longer prefetch dozens of pages at once; loading skeletons while a page opens; smoother scrolling.
- Offline cache upgraded: app pages open instantly from the device and refresh in the background, and build files are served straight from the cache.

### Daily check-in notification
- New web push notification every morning at about 8:30 AM IST, for example "RideCare: 5 reminders due today, 2 overdue". Tapping it opens Messages. Nothing is sent when nothing is due.
- Settings: toggle, Test notification button, permission guidance, and an iPhone note (add to Home Screen, iOS 16.4+).
- Optional email fallback: the same summary by email when no phone could be reached.
- Expired device subscriptions are removed automatically.
- Database migration 011 (owner-only `push_subscriptions` table and the email fallback switch).

### Friendlier messages
- Every template (delivery, service, grace and void, completion, EMI, review, feedback, birthday, festival) rewritten to be warm and polite, in English then Bengali, with a few emojis.
- Friendly email subjects; Settings previews each template with sample data and shows the SMS length.
- Migration 010 updates only templates you had not customised.

### Free service and EMI
- Pick the first EMI date when adding a delivery or loan (month-end safe).
- A bilingual completion message after each free service, with a different final one after the third.

### Reminders
- Reminders stay visible until you tap Mark sent or Skip; WhatsApp, SMS and email use is shown as badges.

### Added since V1
- Audit hardening fixes (schedule edge cases, owner-only access checks, safer cron and email routes).
- Reports page, printable service receipts, birthday and festival wishes, CSV and JSON export and backup, per-customer activity history.
- Pure-logic test suite.

## 1.0.0

First release: deliveries, three free services with a 10-day grace period, loan EMI tracking, bilingual reminders, Gmail sending, PWA install.
