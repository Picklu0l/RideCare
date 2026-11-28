import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { isGmailConfigured } from "@/lib/mailer";

export async function GET() {
  return NextResponse.json({
    ok: true,
    mode: isSupabaseConfigured() ? "supabase" : "demo",
    gmailConfigured: isGmailConfigured(),
    timestamp: new Date().toISOString(),
  });
}
