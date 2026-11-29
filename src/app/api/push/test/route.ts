import { NextRequest, NextResponse } from "next/server";
import { pushApiContext } from "@/lib/push-api";
import { isPushConfigured, sendPushToAll } from "@/lib/push";

export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const ctx = await pushApiContext(request);
  if ("response" in ctx) return ctx.response;
  if (!isPushConfigured()) {
    return NextResponse.json({ error: "Push is not configured on the server." }, { status: 503 });
  }

  const result = await sendPushToAll(ctx.store, {
    title: "🛵 RideCare: test notification",
    body: "Daily check-ins will look like this. Tap to open Messages.",
    url: "/messages",
    tag: "ridecare-test",
  });
  return NextResponse.json({ ok: result.sent > 0, ...result });
}
