export type PushAvailability =
  | "unsupported"
  | "needs-install"
  | "denied"
  | "ready";

const ENABLED_FLAG = "ridecare:push-enabled";

function isIos(): boolean {
  const ua = navigator.userAgent;
  return /iPad|iPhone|iPod/.test(ua) || (ua.includes("Mac") && navigator.maxTouchPoints > 1);
}

function isStandalone(): boolean {
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
}

export function pushAvailability(): PushAvailability {
  if (typeof window === "undefined") return "unsupported";
  // iPhone only exposes Web Push to a web app added to the Home Screen (iOS 16.4+).
  if (isIos() && !isStandalone()) return "needs-install";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return "unsupported";
  }
  if (Notification.permission === "denied") return "denied";
  return "ready";
}

export function isPushFlagged(): boolean {
  try {
    return window.localStorage.getItem(ENABLED_FLAG) === "1";
  } catch {
    return false;
  }
}

function setFlag(on: boolean) {
  try {
    if (on) window.localStorage.setItem(ENABLED_FLAG, "1");
    else window.localStorage.removeItem(ENABLED_FLAG);
  } catch {
    // Storage can be unavailable in private mode; the server subscription is the source of truth.
  }
}

async function registration(): Promise<ServiceWorkerRegistration> {
  const ready = navigator.serviceWorker.ready;
  const timeout = new Promise<never>((_, reject) =>
    setTimeout(() => reject(new Error("The app is still starting. Try again in a moment.")), 5000)
  );
  return Promise.race([ready, timeout]);
}

function keyToBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const raw = atob((base64Url + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

const SYNCED_KEY = "ridecare:push-synced";

export function keysMatch(sub: PushSubscription, expectedPublicKey: string): boolean {
  const existing = sub.options?.applicationServerKey;
  if (!existing) return true;
  const actual = new Uint8Array(existing);
  const expected = keyToBytes(expectedPublicKey);
  if (actual.length !== expected.length) return false;
  for (let i = 0; i < actual.length; i += 1) {
    if (actual[i] !== expected[i]) return false;
  }
  return true;
}

function recordSynced(endpoint: string, publicKey: string) {
  try {
    window.localStorage.setItem(SYNCED_KEY, `${publicKey}::${endpoint}`);
  } catch {
    // Ignore storage errors
  }
}

function alreadySynced(endpoint: string, publicKey: string): boolean {
  try {
    return window.localStorage.getItem(SYNCED_KEY) === `${publicKey}::${endpoint}`;
  } catch {
    return false;
  }
}

export interface PushServerStatus {
  configured: boolean;
  publicKey: string | null;
  devices: number;
}

export async function fetchPushStatus(): Promise<PushServerStatus> {
  const res = await fetch("/api/push/subscribe", { cache: "no-store" });
  if (!res.ok) throw new Error("Could not reach the server.");
  return (await res.json()) as PushServerStatus;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushAvailability() === "unsupported" || pushAvailability() === "needs-install") return null;
  const reg = await registration();
  return reg.pushManager.getSubscription();
}

async function saveOnServer(sub: PushSubscription) {
  const res = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ subscription: sub.toJSON() }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || "Could not save the notification on the server.");
  }
}

export async function enablePush(): Promise<void> {
  const availability = pushAvailability();
  if (availability === "needs-install") {
    throw new Error("On iPhone, add RideCare to the Home Screen first, then open it from there.");
  }
  if (availability === "unsupported") throw new Error("This browser does not support notifications.");
  if (availability === "denied") {
    throw new Error("Notifications are blocked. Allow them for RideCare in your phone or browser settings.");
  }

  const status = await fetchPushStatus();
  if (!status.configured || !status.publicKey) {
    throw new Error("Notifications are not set up on the server yet.");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Permission was not granted, so no notification will be sent.");
  }

  const reg = await registration();
  let sub = await reg.pushManager.getSubscription();
  if (sub && !keysMatch(sub, status.publicKey)) {
    await sub.unsubscribe().catch(() => undefined);
    sub = null;
  }
  const createdFresh = !sub;
  if (!sub) {
    try {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyToBytes(status.publicKey),
      });
    } catch {
      throw new Error(
        "This device could not register with its push service. Check your connection and that notifications are allowed for RideCare, then try again."
      );
    }
  }
  try {
    await saveOnServer(sub);
    recordSynced(sub.endpoint, status.publicKey);
    setFlag(true);
  } catch (err) {
    if (createdFresh) {
      await sub.unsubscribe().catch(() => undefined);
    }
    throw err;
  }
}

export async function disablePush(): Promise<void> {
  setFlag(false);
  try {
    window.localStorage.removeItem(SYNCED_KEY);
  } catch {
    // Ignore storage errors
  }
  const sub = await currentSubscription().catch(() => null);
  if (!sub) return;
  const endpoint = sub.endpoint;
  await sub.unsubscribe().catch(() => undefined);
  await fetch("/api/push/subscribe", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint }),
  }).catch(() => undefined);
}

export async function sendTestPush(): Promise<{ sent: number }> {
  const res = await fetch("/api/push/test", { method: "POST" });
  const body = (await res.json().catch(() => ({}))) as { sent?: number; error?: string };
  if (!res.ok) throw new Error(body.error || "The test notification could not be sent.");
  return { sent: body.sent ?? 0 };
}

/** Keeps the server copy of this device's subscription current if the browser rotated it. */
export async function resyncPush(): Promise<void> {
  if (!isPushFlagged() || pushAvailability() !== "ready" || Notification.permission !== "granted") return;
  try {
    const status = await fetchPushStatus();
    if (!status.configured || !status.publicKey) return;
    const reg = await registration();
    let sub = await reg.pushManager.getSubscription();
    if (sub && !keysMatch(sub, status.publicKey)) {
      await sub.unsubscribe().catch(() => undefined);
      sub = null;
    }
    const created = !sub;
    if (!sub) {
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: keyToBytes(status.publicKey),
      });
    }
    if (!created && status.devices > 0 && alreadySynced(sub.endpoint, status.publicKey)) {
      return;
    }
    await saveOnServer(sub);
    recordSynced(sub.endpoint, status.publicKey);
  } catch {
    // Best effort; the next app open tries again.
  }
}
