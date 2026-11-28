import { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { readLocalDb, writeLocalDb } from "@/lib/local-db";
import { runDailyMaintenance } from "@/lib/schedule";
import { isGmailConfigured, sendRideCareEmail } from "@/lib/mailer";
import { REMINDER_TYPE_META } from "@/lib/templates";
import { todayISO } from "@/lib/utils";
import type {
  AppSettings,
  Customer,
  Loan,
  MessageTemplate,
  Reminder,
  ReminderType,
  RideCareDatabase,
  Scooty,
  ServiceRecord,
} from "@/types/ridecare";

const DAILY_EMAIL_CAP = 450; // Safe margin below Gmail's ~500/day limit

async function isAuthorizedCronOrOwner(request: NextRequest): Promise<boolean> {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");
  if (secret && authHeader === `Bearer ${secret}`) {
    return true;
  }

  // Allow Vercel Cron header when CRON_SECRET is not set in preview/local
  if (!secret && request.headers.get("x-vercel-cron")) {
    return true;
  }

  if (!isSupabaseConfigured()) {
    return true; // Local Demo Mode
  }

  try {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

async function handleCron(request: NextRequest) {
  const authorized = await isAuthorizedCronOrOwner(request);
  if (!authorized) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const today = todayISO();
  const gmailReady = isGmailConfigured();
  const maintenanceOnly = request.nextUrl.searchParams.get("scope") === "maintenance";

  if (isSupabaseConfigured()) {
    try {
      const admin = createSupabaseAdminClient();
      const [
        { data: customers },
        { data: scooties },
        { data: services },
        { data: loans },
        { data: reminders },
        { data: templates },
        { data: settingsRows },
      ] = await Promise.all([
        admin.from("customers").select("*"),
        admin.from("scooties").select("*"),
        admin.from("services").select("*"),
        admin.from("loans").select("*"),
        admin.from("reminders").select("*"),
        admin.from("templates").select("*"),
        admin.from("settings").select("*").limit(1),
      ]);

      const settings: AppSettings = (settingsRows?.[0] as AppSettings) || {
        id: "default",
        owner_name: "Owner",
        business_name: "RideCare Motors",
        owner_phone: "",
        sender_email: "",
        google_review_link: "",
        booking_link: "",
        updated_at: new Date().toISOString(),
      };

      const snapshot: RideCareDatabase = {
        customers: (customers || []) as Customer[],
        scooties: (scooties || []) as Scooty[],
        services: (services || []) as ServiceRecord[],
        loans: (loans || []) as Loan[],
        reminders: (reminders || []) as Reminder[],
        activity: [],
        templates: (templates || []) as MessageTemplate[],
        settings,
      };

      const { db: nextDb, result } = runDailyMaintenance(snapshot, today);

      for (const id of result.voidedServiceIds) {
        await admin.from("services").update({ status: "void", charge: 100 }).eq("id", id);
      }
      for (const loan of result.rolledLoans) {
        await admin
          .from("loans")
          .update({
            next_emi_date: loan.next_emi_date,
            emis_paid: loan.emis_paid,
            status: loan.status,
          })
          .eq("id", loan.id);
      }
      if (result.addedActivity.length > 0) {
        await admin.from("activity_log").insert(result.addedActivity);
      }
      if (result.removedReminderIds.length > 0) {
        await admin.from("reminders").delete().in("id", result.removedReminderIds);
      }
      if (result.addedReminders.length > 0) {
        await admin.from("reminders").insert(result.addedReminders);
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

      // Auto-send emails for today's pending reminders where customer has email
      let emailsSent = 0;
      let emailsSkippedNoAddress = 0;
      const emailErrors: string[] = [];

      const customerMap = new Map(nextDb.customers.map((c) => [c.id, c]));
      const todaysPending = nextDb.reminders.filter(
        (r) => r.status === "pending" && r.due_date === today
      );

      for (const rem of todaysPending) {
        const customer = customerMap.get(rem.customer_id);
        if (!customer?.email) {
          emailsSkippedNoAddress += 1;
          continue;
        }
        if (!gmailReady || emailsSent >= DAILY_EMAIL_CAP) {
          continue;
        }

        try {
          const meta = REMINDER_TYPE_META[rem.type as ReminderType];
          const subject = `${settings.business_name} — ${meta?.label || "RideCare Reminder"}`;
          await sendRideCareEmail({
            to: customer.email,
            subject,
            messageText: rem.message_text,
            businessName: settings.business_name,
            replyTo: settings.sender_email || undefined,
          });
          await admin
            .from("reminders")
            .update({
              status: "sent",
              channel: "email",
              sent_at: new Date().toISOString(),
            })
            .eq("id", rem.id);
          emailsSent += 1;
        } catch (e) {
          emailErrors.push(`${customer.name}: ${e instanceof Error ? e.message : "send failed"}`);
        }
      }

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
        emailErrors,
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
      result.rolledLoansCount > 0 ||
      result.generatedRemindersCount > 0 ||
      result.removedReminderIds.length > 0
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

  for (const rem of updated.reminders) {
    if (rem.status !== "pending" || rem.due_date !== today) continue;
    const customer = customerMap.get(rem.customer_id);
    if (!customer?.email) {
      emailsSkippedNoAddress += 1;
      continue;
    }
    if (!gmailReady || emailsSent >= DAILY_EMAIL_CAP) {
      continue;
    }
    try {
      const meta = REMINDER_TYPE_META[rem.type];
      await sendRideCareEmail({
        to: customer.email,
        subject: `${updated.settings.business_name} — ${meta?.label || "RideCare Reminder"}`,
        messageText: rem.message_text,
        businessName: updated.settings.business_name,
        replyTo: updated.settings.sender_email || undefined,
      });
      sentIds.add(rem.id);
      emailsSent += 1;
    } catch (e) {
      emailErrors.push(`${customer.name}: ${e instanceof Error ? e.message : "send failed"}`);
    }
  }

  if (sentIds.size > 0) {
    const nowIso = new Date().toISOString();
    updated.reminders = updated.reminders.map((r) =>
      sentIds.has(r.id)
        ? { ...r, status: "sent", channel: "email", sent_at: nowIso }
        : r
    );
  }

  writeLocalDb(updated);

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
  });
}

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}
