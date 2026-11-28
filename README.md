# RideCare (Version 1)

Single-owner PWA to track scooty deliveries, 3 free services (with 10-day grace and Rs 100 void charge), loan EMI dates, and bilingual (English + বাংলা) reminders across mobile and laptop.

---

## Features (Version 1)

- **Dashboard (`/`)**: Overview counts (customers, scooties, deliveries this month, services due, loans with EMI soon, pending messages), Today's Reminders, Overdue & Grace Watch, and quick `+ Add Delivery`.
- **Add Delivery**: Creates customer (or links an existing customer), scooty details, optional loan EMI schedule, 3 free services (`+1m / 500 km`, `+2m / 1000 km`, `+3m / 1500 km`), and scheduled bilingual EN + BN reminders.
- **Customers (`/customers` & `/customers/[id]`)**: Instant search by name, phone, registration number, chassis number, or model; filter chips; customer detail with editable profile/notes, scooties & 3-step visual service timeline (Mark Done / Mark Paid ₹100), loan EMI schedule management, quick Booking/Review links, and message history.
- **Messages (`/messages`)**: Prefilled English + Bengali reminders with inline text editing, `WhatsApp` (`wa.me` prefilled), `SMS` (`sms:` prefilled), `Email` (Gmail SMTP), `Mark Sent`, and `Skip`.
- **Settings (`/settings`)**: Showroom details, Google Review & booking website links, editable EN + বাংলা templates for all 12 reminder types, and daily cron trigger.
- **PWA**: Installable on Android, iOS (Add to Home Screen), and desktop (`public/manifest.json` + `public/sw.js`).
- **Dual Mode**: Runs out-of-the-box in **Local Seed / Demo Mode** when Supabase environment variables are absent, or with full **Supabase Postgres + Auth + Realtime** in production.

---

## 1. Local Development (Demo / Seed Mode)

No external credentials are required to run RideCare locally:

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without Supabase keys in `.env.local`, RideCare boots in **Local Demo Mode** using persisted JSON state (`/tmp/ridecare-v1-local-db.json`) preloaded with sample customers, scooties, services, loans, and EN+BN reminders. You can reset the sample data anytime from **Settings → Reset Demo Data**.

---

## 2. Supabase Setup (Postgres, Single-Owner Auth, RLS, Realtime)

1. Create a new project at [supabase.com](https://supabase.com).
2. In the **SQL Editor**, run the migration files in order:
   - `supabase/migrations/001_initial_schema.sql` — creates all tables (`owner_config`, `customers`, `scooties`, `services`, `loans`, `reminders`, `templates`, `settings`), indexes, single-owner RLS policies (`is_ridecare_owner()`), and enables Supabase Realtime.
   - `supabase/migrations/002_seed_templates_and_settings.sql` — inserts the 12 default English + Bengali templates and default settings row.
   - *(Optional)* `supabase/seed.sql` — inserts 3 sample customers/scooties if you want starter data.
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
   - `NEXT_PUBLIC_APP_URL` (`https://your-app.vercel.app`)
3. `vercel.json` configures Vercel Cron to call `/api/cron/daily` daily at `0 3 * * *` UTC (`08:30 AM IST`):
   - Automatically voids pending services past their 10-day grace period (`status = 'void'`, `charge = 100`).
   - Rolls forward past-due active loans to next month's `emi_day`.
   - Idempotently generates today's reminder rows.
   - Auto-sends Gmail emails for today's pending reminders (for customers with an email on file).
4. Vercel automatically sends `Authorization: Bearer <CRON_SECRET>` when `CRON_SECRET` is configured.

---

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Build for production
- `npm run start` — Start production server
- `npm run lint` — Run ESLint
