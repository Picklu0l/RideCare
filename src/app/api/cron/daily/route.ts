import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { verifyRideCareOwner } from "@/lib/supabase/owner";
import { fetchAllPages } from "@/lib/supabase/paginate";
import { readLocalDb, writeLocalDb } from "@/lib/local-db";
import { runDailyMaintenance } from "@/lib/schedule";
import { createRideCareTransporter, isGmailConfigured, sendRideCareEmail } from "@/lib/mailer";
import { DEFAULT_TEMPLATES, emailSubjectFor, mergeDefaultTemplates } from "@/lib/templates";
import { isDueForAutoEmail, withChannelUsed } from "@/lib/reminder-channels";
import { runDailyCheckin, type CheckinResult } from "@/lib/daily-checkin";
import { createDemoPushStore, createSupabasePushStore, type PushStore } from "@/lib/push-store";
import { effectiveSenderEmail, todayISO } from "@/lib/utils";
import type {
  AppSettings,
  Customer,
  Loan,
  MessageTemplate,
  Reminder,
  RideCareDatabase,
  Scooty,
  ServiceRecord,
} from "@/types/ridecare";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const DAILY_EMAIL_CAP = 450; // Safe margin below Gmail's ~500/day limit
const CRON_SOFT_TIME_BUDGET_MS = 48_000; // Leave headroom before 60s Hobby timeout

function hasValidCronBearer(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) return false;
  const authHeader = request.headers.get("authorization") || "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(authHeader);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function isSameOriginPost(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // non-browser callers already fail cookie auth unless cookies exist
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const requestHost = forwardedHost || request.headers.get("host") || request.nextUrl.host;
    return originHost === requestHost || originHost === request.nextUrl.host;
  } catch {
    return false;
  }
}

async function isAuthorized(request: NextRequest, allowOwnerSession: boolean): Promise<boolean> {
  if (hasValidCronBearer(request)) {
    return true;
  }

  if (!isSupabaseConfigured()) {
    return allowOwnerSession ? isSameOriginPost(request) : false;
  }

  if (!allowOwnerSession || !isSameOriginPost(request)) {
    return false;
  }

  try {
    const supabase = await createSupabaseServerClient();
    return await verifyRideCareOwner(supabase);
  } catch {
    return false;
  }
}

async function runCheckinSafely(params: {
  store: PushStore;
  reminders: Reminder[];
  settings: AppSettings;
  today: string;
  origin: string;
  gmailReady: boolean;
}): Promise<CheckinResult | { error: string }> {
  const ownerEmail = effectiveSenderEmail(params.settings.sender_email, process.env.GMAIL_USER);
  try {
    return await runDailyCheckin({
      store: params.store,
      reminders: params.reminders,
      today: params.today,
      origin: params.origin,
      emailFallbackEnabled: Boolean(params.settings.daily_email_fallback),
      sendEmail:
        params.gmailReady && ownerEmail
          ? async ({ subject, text }) => {
              const sent = await sendRideCareEmail({
                to: ownerEmail,
                subject,
                messageText: text,
                businessName: params.settings.business_name,
              });
              return sent.delivered;
            }
          : undefined,
    });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "check-in failed" };
  }
}

async function handleCron(request: NextRequest, allowOwnerSession: boolean) {
  const authorized = await isAuthorized(request, allowOwnerSession);
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const startedAt = Date.now();
  const today = todayISO();
  const gmailReady = isGmailConfigured();
  const maintenanceOnly = request.nextUrl.searchParams.get("scope") === "maintenance";

  if (isSupabaseConfigured()) {
    try {
      const admin = createSupabaseAdminClient();
      const [
        { data: customers, error: custErr },
        { data: scooties, error: scErr },
        { data: services, error: svErr },
        { data: loans, error: lnErr },
        { data: reminders, error: remErr },
        { data: templates, error: tplErr },
        { data: settingsRows, error: setErr },
      ] = await Promise.all([
        fetchAllPages<Customer>((from, to) =>
          admin.from("customers").select("*").order("id", { ascending: true }).range(from, to)
        ),
        fetchAllPages<Scooty>((from, to) =>
          admin.from("scooties").select("*").order("id", { ascending: true }).range(from, to)
        ),
        fetchAllPages<ServiceRecord>((from, to) =>
          admin.from("services").select("*").order("id", { ascending: true }).range(from, to)
        ),
        fetchAllPages<Loan>((from, to) =>
          admin.from("loans").select("*").order("id", { ascending: true }).range(from, to)
        ),
        fetchAllPages<Reminder>((from, to) =>
          admin.from("reminders").select("*").order("id", { ascending: true }).range(from, to)
        ),
        admin.from("templates").select("*"),
        admin.from("settings").select("*").limit(1),
      ]);

      const readErr = custErr || scErr || svErr || lnErr || remErr || tplErr || setErr;
      if (readErr) {
        return NextResponse.json({ error: readErr.message }, { status: 500 });
      }

      const settings: AppSettings = (settingsRows?.[0] as AppSettings) || {
        id: "default",
        owner_name: "Owner",
        business_name: "RideCare Motors",
        sender_email: "",
        google_review_link: "",
        booking_link: "",
        updated_at: new Date().toISOString(),
      };

      const nowIso = new Date().toISOString();
      const mergedTemplates =
        templates && templates.length > 0
          ? mergeDefaultTemplates(templates as MessageTemplate[], nowIso)
          : DEFAULT_TEMPLATES.map((t) => ({ ...t, updated_at: nowIso }));

      const snapshot: RideCareDatabase = {
        customers: (customers || []) as Customer[],
        scooties: (scooties || []) as Scooty[],
        services: (services || []) as ServiceRecord[],
        loans: (loans || []) as Loan[],
        reminders: (reminders || []) as Reminder[],
        activity: [],
        templates: mergedTemplates,
        settings,
      };

      const { db: nextDb, result } = runDailyMaintenance(snapshot, today);

      if (result.voidedServiceIds.length > 0) {
        const { error } = await admin
          .from("services")
          .update({ status: "void", charge: 100 })
          .in("id", result.voidedServiceIds);
        if (error) throw new Error(error.message);
      }
      for (const svc of result.pulledServices) {
        const { error } = await admin
          .from("services")
          .update({ due_date: svc.due_date, km_triggered: svc.km_triggered })
          .eq("id", svc.id);
        if (error) throw new Error(error.message);
      }
      for (const loan of result.rolledLoans) {
        const { error } = await admin
          .from("loans")
          .update({
            next_emi_date: loan.next_emi_date,
            emis_paid: loan.emis_paid,
            status: loan.status,
          })
          .eq("id", loan.id);
        if (error) throw new Error(error.message);
      }
      if (result.addedActivity.length > 0) {
        const { error } = await admin
          .from("activity_log")
          .upsert(result.addedActivity, { onConflict: "id", ignoreDuplicates: true });
        if (error) throw new Error(error.message);
      }
      if (result.removedReminderIds.length > 0) {
        const { error } = await admin
          .from("reminders")
          .delete()
          .in("id", result.removedReminderIds);
        if (error) throw new Error(error.message);
      }
      if (result.addedReminders.length > 0) {
        const { error } = await admin
          .from("reminders")
          .upsert(result.addedReminders, {
            onConflict: "type,ref_id,due_date",
            ignoreDuplicates: true,
          });
        if (error) throw new Error(error.message);
      }

      if (maintenanceOnly) {
        return NextResponse.json({
          ok: true,
          mode: "supabase",
          date: today,
          voidedServicesCount: result.voidedServicesCount,
          rolledLoansCount: result.rolledLoansCount,
          generatedRemindersCount: result.generatedRemindersCount,
          gmailConfigured: gmailReady,
          emailsSent: 0,
          emailsSkippedNoAddress: 0,
          emailErrors: [],
        });
      }

      let emailsSent = 0;
      let emailsSkippedNoAddress = 0;
      let stoppedEarlyForBudget = false;
      const emailErrors: string[] = [];

      const customerMap = new Map(nextDb.customers.map((c) => [c.id, c]));
      const todaysPending = nextDb.reminders.filter(
        (r) => isDueForAutoEmail(r, today)
      );

      const emailQueue: Array<{ rem: Reminder; customer: Customer }> = [];
      for (const rem of todaysPending) {
        const customer = customerMap.get(rem.customer_id);
        if (!customer?.email) {
          emailsSkippedNoAddress += 1;
          continue;
        }
        if (gmailReady && emailQueue.length < DAILY_EMAIL_CAP) {
          emailQueue.push({ rem, customer });
        }
      }

      const transporter = gmailReady ? createRideCareTransporter() : null;
      const emailedIds: string[] = [];
      const BATCH_SIZE = 5;
      const replyTo = effectiveSenderEmail(settings.sender_email) || undefined;
      try {
        for (let i = 0; i < emailQueue.length; i += BATCH_SIZE) {
          if (Date.now() - startedAt > CRON_SOFT_TIME_BUDGET_MS) {
            stoppedEarlyForBudget = true;
            break;
          }
          const batch = emailQueue.slice(i, i + BATCH_SIZE);
          await Promise.all(
            batch.map(async ({ rem, customer }) => {
              try {
                const subject = emailSubjectFor(rem.type, settings.business_name);
                await sendRideCareEmail({
                  to: customer.email!,
                  subject,
                  messageText: rem.message_text,
                  businessName: settings.business_name,
                  replyTo,
                  transporter,
                });
                emailedIds.push(rem.id);
                emailsSent += 1;
              } catch (e) {
                emailErrors.push(
                  `${customer.name}: ${e instanceof Error ? e.message : "send failed"}`
                );
              }
            })
          );
        }
        if (emailedIds.length > 0) {
          const { error: updErr } = await admin.rpc("merge_reminder_channel_log", {
            p_ids: emailedIds,
            p_channel: "email",
            p_used_at: new Date().toISOString(),
          });
          if (updErr) throw new Error(updErr.message);
        }
      } finally {
        transporter?.close();
      }

      const checkin = await runCheckinSafely({
        store: createSupabasePushStore(admin),
        reminders: nextDb.reminders,
        settings,
        today,
        origin: request.nextUrl.origin,
        gmailReady,
      });

      return NextResponse.json({
        ok: true,
        mode: "supabase",
        date: today,
        voidedServicesCount: result.voidedServicesCount,
        rolledLoansCount: result.rolledLoansCount,
        generatedRemindersCount: result.generatedRemindersCount,
        gmailConfigured: gmailReady,
        emailsSent,
        emailsSkippedNoAddress,
        stoppedEarlyForBudget,
        emailErrors,
        checkin,
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Cron execution failed" },
        { status: 500 }
      );
    }
  }

  // Local Demo Mode
  const current = readLocalDb();
  const { db: updated, result } = runDailyMaintenance(current, today);

  if (maintenanceOnly) {
    if (
      result.voidedServicesCount > 0 ||
      result.pulledServices.length > 0 ||
      result.rolledLoansCount > 0 ||
      result.generatedRemindersCount > 0 ||
      result.removedReminderIds.length > 0 ||
      result.addedActivity.length > 0
    ) {
      writeLocalDb(updated);
    }
    return NextResponse.json({
      ok: true,
      mode: "demo",
      date: today,
      voidedServicesCount: result.voidedServicesCount,
      rolledLoansCount: result.rolledLoansCount,
      generatedRemindersCount: result.generatedRemindersCount,
      gmailConfigured: gmailReady,
      emailsSent: 0,
      emailsSkippedNoAddress: 0,
      emailErrors: [],
    });
  }

  let emailsSent = 0;
  let emailsSkippedNoAddress = 0;
  const emailErrors: string[] = [];

  const customerMap = new Map(updated.customers.map((c) => [c.id, c]));
  const sentIds = new Set<string>();
  const transporter = gmailReady ? createRideCareTransporter() : null;

  try {
    for (const rem of updated.reminders) {
      if (!isDueForAutoEmail(rem, today)) continue;
      if (Date.now() - startedAt > CRON_SOFT_TIME_BUDGET_MS) break;
      const customer = customerMap.get(rem.customer_id);
      if (!customer?.email) {
        emailsSkippedNoAddress += 1;
        continue;
      }
      if (!gmailReady || emailsSent >= DAILY_EMAIL_CAP) {
        continue;
      }
      try {
        await sendRideCareEmail({
          to: customer.email,
          subject: emailSubjectFor(rem.type, updated.settings.business_name),
          messageText: rem.message_text,
          businessName: updated.settings.business_name,
          replyTo: effectiveSenderEmail(updated.settings.sender_email) || undefined,
          transporter,
        });
        sentIds.add(rem.id);
        emailsSent += 1;
      } catch (e) {
        emailErrors.push(`${customer.name}: ${e instanceof Error ? e.message : "send failed"}`);
      }
    }
  } finally {
    transporter?.close();
  }

  if (sentIds.size > 0) {
    const nowIso = new Date().toISOString();
    updated.reminders = updated.reminders.map((r) =>
      sentIds.has(r.id) ? withChannelUsed(r, "email", nowIso) : r
    );
  }

  writeLocalDb(updated);

  const checkin = await runCheckinSafely({
    store: createDemoPushStore(),
    reminders: updated.reminders,
    settings: updated.settings,
    today,
    origin: request.nextUrl.origin,
    gmailReady,
  });

  return NextResponse.json({
    ok: true,
    mode: "demo",
    date: today,
    voidedServicesCount: result.voidedServicesCount,
    rolledLoansCount: result.rolledLoansCount,
    generatedRemindersCount: result.generatedRemindersCount,
    gmailConfigured: gmailReady,
    emailsSent,
    emailsSkippedNoAddress,
    emailErrors,
    checkin,
  });
}

// GET is strictly reserved for Vercel Cron with Authorization: Bearer <CRON_SECRET>
export async function GET(request: NextRequest) {
  return handleCron(request, false);
}

// POST allows the signed-in owner (e.g. app focus maintenance) or Bearer secret
export async function POST(request: NextRequest) {
  return handleCron(request, true);
}
