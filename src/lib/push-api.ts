import { NextRequest, NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { verifyRideCareOwner } from "@/lib/supabase/owner";
import { createDemoPushStore, createSupabasePushStore, type PushStore } from "@/lib/push-store";

export type PushApiContext = { store: PushStore } | { response: NextResponse };

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    const originHost = new URL(origin).host;
    const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
    const requestHost = forwardedHost || request.headers.get("host") || request.nextUrl.host;
    return originHost === requestHost || originHost === request.nextUrl.host;
  } catch {
    return false;
  }
}

/** Owner-only access to the subscription store; the browser client's RLS policy applies in Supabase mode. */
export async function pushApiContext(request: NextRequest): Promise<PushApiContext> {
  if (request.method !== "GET" && !isSameOrigin(request)) {
    return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  }
  if (!isSupabaseConfigured()) return { store: createDemoPushStore() };

  const supabase = await createSupabaseServerClient();
  if (!(await verifyRideCareOwner(supabase))) {
    return { response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) };
  }
  return { store: createSupabasePushStore(supabase) };
}
