import type { ActivityEntry, ActivityKind } from "@/types/ridecare";
import { generateUuid } from "@/lib/utils";

export function makeActivity(
  entry: {
    customer_id: string;
    scooty_id: string | null;
    kind: ActivityKind;
    title: string;
    detail?: string;
  },
  occurredAt: string = new Date().toISOString()
): ActivityEntry {
  return {
    id: generateUuid(),
    customer_id: entry.customer_id,
    scooty_id: entry.scooty_id,
    kind: entry.kind,
    title: entry.title,
    detail: entry.detail ?? "",
    occurred_at: occurredAt,
  };
}
