# RideCare (Version 1)

Single-owner PWA to track scooty deliveries, 3 free services (with 10-day grace and Rs 100 void charge), loan EMI dates, and bilingual (English + বাংলা) reminders across mobile and laptop.

---

## Features (Version 1)

- **Dashboard (`/`)**: Today's message count, customers, deliveries this month, services to watch, EMIs coming up, and a "Needs attention" view.
- **Add Delivery**: One form creates the customer and their single scooty (name, phone, email, model, delivery date, optional loan: Bajaj Finance or Akasa Finance, EMI amount and tenure). It also schedules the 3 free services (`+1m / 500 km`, `+2m / 1000 km`, `+3m / 1500 km`) and every reminder below. There is no separate "Add Customer" step.
- **One scooty per customer**: the customer page shows that scooty, its 3-step service timeline (Mark done / Mark paid ₹100), the loan EMI, contact details and message history. Migration `003_one_scooty_per_customer.sql` enforces this in Postgres.
- **Messages (`/messages`)**: Every reminder on its own date, grouped by day and then by customer. Tabs: To send, Opened, Upcoming, Done, All. Each message shows English first and বাংলা second, with `WhatsApp`, `SMS`, `Email`, `Mark sent`, `Skip` and inline editing. Tapping WhatsApp or SMS marks that reminder as opened today (it moves to Opened and is not listed as unsent again); `Mark sent` still closes it. When a customer has two or more pending reminders on the same day, `Combine into one` offers a single English + বাংলা message with its own WhatsApp, SMS and `Mark all sent` buttons.
- **Automatic daily check**: runs when the app opens (and again when a new day starts while it is open) and from the daily route `/api/cron/daily`. It marks services past the 10-day grace as `void` with a ₹100 charge, rolls loan EMI dates forward, and creates any missing reminder rows. It is idempotent.
- **Loans**: company (Bajaj Finance or Akasa Finance), EMI amount in rupees and tenure in months. The loan starts on the delivery date. The EMI date is fixed by company: Bajaj Finance is the 1st of every month, Akasa Finance the 5th (`FINANCE_COMPANIES` in `src/lib/config.ts`). The first EMI is the first such date after delivery. The dashboard, customers list, customer page and Messages show the company, amount and progress such as `EMI 3 of 12`. One EMI reminder per EMI goes out `EMI_REMINDER_DAYS_BEFORE` days before the EMI date (3, set in `src/lib/config.ts`), with the amount, company and progress in English then বাংলা. "Mark EMI paid" on the customer page counts an EMI early.
- **Odometer and activity**: on the customer page, set the current km. The last km and its date are shown. If the km reaches 500 / 1000 / 1500 before the month date, that free service becomes due immediately. The Activity card lists delivery, service done, service lapsed, odometer updates, loan events and messages sent in time order.
- **Reminder schedule**: delivery thank-you (day 0), Google review (+3 days), free service reminder (7 days before, on the due day, last grace day), void / ₹100 notice (day after grace ends), booking link (on the due day), EMI reminder (3 days before the EMI date), service feedback (day after service) and Google review (2 days after service).
- **Settings (`/settings`)**: Showroom details, Google review and booking links, editable EN + বাংলা templates for all reminder types.
- **PWA**: Installable on Android, iOS (Add to Home Screen), and desktop (`public/manifest.json` + `public/sw.js`).
- **Dual Mode**: Runs out-of-the-box in **Local Seed / Demo Mode** when Supabase environment variables are absent, or with full **Supabase Postgres + Auth + Realtime** in production.

---

## 1. Local Development (Demo / Seed Mode)

No external credentials are required to run RideCare locally:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without Supabase keys in `.env.local`, RideCare boots in **Local Demo Mode** using persisted JSON state (`/tmp/ridecare-v1-local-db.json`) preloaded with sample customers, scooties, services, loans, and EN+BN reminders.

---

## 2. Supabase Setup (Postgres, Single-Owner Auth, RLS, Realtime)

1. Create a new project at [supabase.com](https://supabase.com).
2. In the **SQL Editor**, run the migration files in order:
   - `supabase/migrations/001_initial_schema.sql` — creates all tables (`owner_config`, `customers`, `scooties`, `services`, `loans`, `reminders`, `templates`, `settings`), indexes, single-owner RLS policies (`is_ridecare_owner()`), and enables Supabase Realtime.
   - `supabase/migrations/002_seed_templates_and_settings.sql` — inserts the 12 default English + Bengali templates and default settings row.
   - `supabase/migrations/003_one_scooty_per_customer.sql` — enforces one scooty per customer (unique index).
   - `supabase/migrations/004_loan_emi_tracking.sql` — adds loan EMI amount, tenure and paid count, and the EMI message templates.
   - `supabase/migrations/005_activity_odometer_opened.sql` — adds the odometer date, early km-based service flag, opened WhatsApp/SMS columns on reminders and the `activity_log` table.
   - `supabase/migrations/006_cleanup_loans_reg_emi_reminder.sql` — drops registration and chassis numbers and other unused columns, aligns active loans to the company EMI day, and replaces the three EMI reminders with one.
3. **Create the single owner account**:
   - Go to **Authentication → Users → Add user → Create new user** (enter your owner email + password and confirm user).
   - The trigger `on_auth_user_created_claim_owner` automatically inserts this first user into `public.owner_config`. All RLS policies verify `auth.uid()` matches `owner_config`.
   - Disable public signups under **Authentication → Providers → Email** (or **User Signups** toggle) so no other accounts can be created.
4. *(Optional, avoids Supabase free-tier pausing)* Enable `pg_cron` in **Database → Extensions** and run:
   ```sql
   SELECT cron.schedule('ridecare-keepalive', '0 */12 * * *', $$SELECT 1;$$);
   ```
5. Copy your project keys from **Project Settings → API** into `.env.local`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (used only by the server-side daily cron route `/api/cron/daily`)

---

## 3. Gmail App Password Setup (SMTP)

RideCare sends emails through Gmail SMTP (`smtp.gmail.com:465`) via `nodemailer` from `/api/email/send` and `/api/cron/daily` (daily cap safely limited below Gmail's ~500/day limit; customers without an email address are skipped).

1. Sign in to the Google Account you want to send reminders from.
2. Open **Google Account → Security** and turn on **2-Step Verification**.
3. Search for **App passwords** in Google Account settings (or visit `https://myaccount.google.com/apppasswords`).
4. Create a new App Password named `RideCare` and copy the 16-character password.
5. Set in `.env.local` (and Vercel Environment Variables):
   ```env
   GMAIL_USER=your.showroom@gmail.com
   GMAIL_APP_PASSWORD=xxxx xxxx xxxx xxxx
   ```

---

## 4. Vercel Deployment & Daily Cron

1. Push this repository to GitHub (or import into Vercel).
2. In **Vercel Project Settings → Environment Variables**, add all variables from `.env.example`:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `GMAIL_USER`
   - `GMAIL_APP_PASSWORD`
   - `CRON_SECRET` (generate a strong random string, e.g. `openssl rand -hex 32`)
3. `vercel.json` configures Vercel Cron to call `/api/cron/daily` daily at `0 3 * * *` UTC (`08:30 AM IST`):
   - Automatically voids pending services past their 10-day grace period (`status = 'void'`, `charge = 100`).
   - Loans: each EMI date that has passed counts one EMI as paid and rolls the next date forward one month. When the paid count reaches the tenure the loan becomes `closed` and its EMI reminders stop.
   - Idempotently generates today's reminder rows.
   - Auto-sends Gmail emails for today's pending reminders (for customers with an email on file).
4. Vercel automatically sends `Authorization: Bearer <CRON_SECRET>` when `CRON_SECRET` is configured.

---

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Build for production
- `npm run start` — Start production server
- `npm run lint` — Run ESLint
