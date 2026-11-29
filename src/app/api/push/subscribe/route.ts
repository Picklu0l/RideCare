import { NextRequest, NextResponse } from "next/server";
import { pushApiContext } from "@/lib/push-api";
import { getVapidPublicKey, isPushConfigured } from "@/lib/push";

export const dynamic = "force-dynamic";

interface SubscriptionBody {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
}

function parseSubscription(body: SubscriptionBody) {
  const endpoint = typeof body.endpoint === "string" ? body.endpoint : "";
  const p256dh = typeof body.keys?.p256dh === "string" ? body.keys.p256dh : "";
  const auth = typeof body.keys?.auth === "string" ? body.keys.auth : "";
  let valid = Boolean(p256dh && auth);
  try {
    valid = valid && new URL(endpoint).protocol === "https:";
  } catch {
    valid = false;
  }
  return valid ? { endpoint, p256dh, auth } : null;
}

export async function GET(request: NextRequest) {
  const ctx = await pushApiContext(request);
  if ("response" in ctx) return ctx.response;

  const configured = isPushConfigured();
  const devices = configured ? (await ctx.store.list()).length : 0;
  return NextResponse.json({
    configured,
    publicKey: configured ? getVapidPublicKey() : null,
    devices,
  });
}

export async function POST(request: NextRequest) {
  const ctx = await pushApiContext(request);
  if ("response" in ctx) return ctx.response;
  if (!isPushConfigured()) {
    return NextResponse.json({ error: "Push is not configured on the server." }, { status: 503 });
  }

  const body = (await request.json().catch(() => ({}))) as { subscription?: SubscriptionBody };
  const sub = parseSubscription(body.subscription ?? {});
  if (!sub) return NextResponse.json({ error: "Invalid subscription." }, { status: 400 });

  await ctx.store.save({ ...sub, user_agent: (request.headers.get("user-agent") ?? "").slice(0, 200) });
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest) {
  const ctx = await pushApiContext(request);
  if ("response" in ctx) return ctx.response;

  const body = (await request.json().catch(() => ({}))) as { endpoint?: unknown };
  if (typeof body.endpoint !== "string" || !body.endpoint) {
    return NextResponse.json({ error: "endpoint is required." }, { status: 400 });
  }
  await ctx.store.remove([body.endpoint]);
  return NextResponse.json({ ok: true });
}
