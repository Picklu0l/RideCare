import { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { readLocalDb, resetLocalDb, writeLocalDb } from "@/lib/local-db";
import type { RideCareDatabase } from "@/types/ridecare";

export async function GET() {
  if (isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not available in Supabase mode" }, { status: 404 });
  }
  const db = readLocalDb();
  return NextResponse.json(db);
}

export async function PUT(request: NextRequest) {
  if (isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not available in Supabase mode" }, { status: 404 });
  }
  try {
    const nextDb = (await request.json()) as RideCareDatabase;
    if (!nextDb || !Array.isArray(nextDb.customers) || !nextDb.settings) {
      return NextResponse.json({ error: "Invalid database payload" }, { status: 400 });
    }
    const saved = writeLocalDb(nextDb);
    return NextResponse.json(saved);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save local DB" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  if (isSupabaseConfigured()) {
    return NextResponse.json({ error: "Not available in Supabase mode" }, { status: 404 });
  }
  try {
    const body = (await request.json()) as { action?: string };
    if (body.action === "reset") {
      const fresh = resetLocalDb();
      return NextResponse.json(fresh);
    }
    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed local DB action" },
      { status: 500 }
    );
  }
}
