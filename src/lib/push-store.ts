import fs from "node:fs";
import type { SupabaseClient } from "@supabase/supabase-js";

export interface StoredPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
  user_agent?: string;
}

export interface PushStore {
  list(): Promise<StoredPushSubscription[]>;
  save(sub: StoredPushSubscription): Promise<void>;
  remove(endpoints: string[]): Promise<void>;
  touch(endpoints: string[]): Promise<void>;
}

export function createSupabasePushStore(client: SupabaseClient): PushStore {
  return {
    async list() {
      const { data, error } = await client
        .from("push_subscriptions")
        .select("endpoint,p256dh,auth,user_agent");
      if (error) throw new Error(error.message);
      return (data ?? []) as StoredPushSubscription[];
    },
    async save(sub) {
      const { error } = await client
        .from("push_subscriptions")
        .upsert(
          { ...sub, user_agent: sub.user_agent ?? "" },
          { onConflict: "endpoint" }
        );
      if (error) throw new Error(error.message);
    },
    async remove(endpoints) {
      if (endpoints.length === 0) return;
      const { error } = await client.from("push_subscriptions").delete().in("endpoint", endpoints);
      if (error) throw new Error(error.message);
    },
    async touch(endpoints) {
      if (endpoints.length === 0) return;
      await client
        .from("push_subscriptions")
        .update({ last_success_at: new Date().toISOString() })
        .in("endpoint", endpoints);
    },
  };
}

const DEMO_PATH = process.env.RIDECARE_LOCAL_PUSH_PATH || "/tmp/ridecare-v1-push-subs.json";

function readDemo(): StoredPushSubscription[] {
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ DEMO_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(/*turbopackIgnore: true*/ DEMO_PATH, "utf8"));
      if (Array.isArray(parsed)) return parsed as StoredPushSubscription[];
    }
  } catch {
    // Treat an unreadable demo file as empty.
  }
  return [];
}

function writeDemo(subs: StoredPushSubscription[]) {
  fs.writeFileSync(/*turbopackIgnore: true*/ DEMO_PATH, JSON.stringify(subs), "utf8");
}

export function createDemoPushStore(): PushStore {
  return {
    async list() {
      return readDemo();
    },
    async save(sub) {
      writeDemo([...readDemo().filter((s) => s.endpoint !== sub.endpoint), sub]);
    },
    async remove(endpoints) {
      const gone = new Set(endpoints);
      writeDemo(readDemo().filter((s) => !gone.has(s.endpoint)));
    },
    async touch() {},
  };
}
