import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isGmailConfigured } from "@/lib/mailer";
import { isPushConfigured } from "@/lib/push";
import { APP_VERSION } from "@/lib/version";

export async function GET() {
  return NextResponse.json({
    ok: true,
    version: APP_VERSION,
    mode: isSupabaseConfigured() ? "supabase" : "demo",
    gmailConfigured: isGmailConfigured(),
    pushConfigured: isPushConfigured(),
    timestamp: new Date().toISOString(),
  });
}
