import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { isGmailConfigured } from "@/lib/mailer";
import { isPushConfigured } from "@/lib/push";
import { APP_VERSION } from "@/lib/version";

export const dynamic = "force-dynamic";

export async function GET() {
  let dbOk = true;
  if (isSupabaseConfigured() && process.env.SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const admin = createSupabaseAdminClient();
      const { error } = await admin.from("settings").select("id").limit(1);
      dbOk = !error;
    } catch {
      dbOk = false;
    }
  }

  return NextResponse.json({
    ok: true,
    dbOk,
    version: APP_VERSION,
    mode: isSupabaseConfigured() ? "supabase" : "demo",
    gmailConfigured: isGmailConfigured(),
    pushConfigured: isPushConfigured(),
    timestamp: new Date().toISOString(),
  });
}
