# Changelog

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
