import { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/lib/supabase/server";
import { readLocalDb, writeLocalDb } from "@/lib/local-db";
import { runDailyMaintenance } from "@/lib/schedule";
import { todayISO } from "@/lib/utils";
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
        templates: (templates || []) as MessageTemplate[],
        settings,
      };

      const { result } = runDailyMaintenance(snapshot, today);

      for (const id of result.voidedServiceIds) {
        await admin.from("services").update({ status: "void", charge: 100 }).eq("id", id);
      }
      for (const loan of result.rolledLoans) {
        await admin
          .from("loans")
          .update({ next_emi_date: loan.next_emi_date })
          .eq("id", loan.id);
      }
      if (result.removedReminderIds.length > 0) {
        await admin.from("reminders").delete().in("id", result.removedReminderIds);
      }
      if (result.addedReminders.length > 0) {
        await admin.from("reminders").insert(result.addedReminders);
      }

      return NextResponse.json({
        ok: true,
        mode: "supabase",
        date: today,
        voidedServicesCount: result.voidedServicesCount,
        rolledLoansCount: result.rolledLoansCount,
        generatedRemindersCount: result.generatedRemindersCount,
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
  });
}

export async function GET(request: NextRequest) {
  return handleCron(request);
}

export async function POST(request: NextRequest) {
  return handleCron(request);
}
