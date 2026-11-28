import type {
  ActivityEntry,
  ActivityKind,
  RideCareDatabase,
  Scooty,
  ServiceRecord,
} from "@/types/ridecare";
import { REMINDER_TYPE_META } from "@/lib/templates";
import { addDays } from "@/lib/utils";
import { makeActivity } from "@/lib/activity-entry";
import { formatRupees } from "@/lib/loan";
import { getGraceEndDate } from "@/lib/schedule";

export interface OdometerUpdate {
  db: RideCareDatabase;
  scooty: Scooty;
  previousKm: number;
  dueNow: ServiceRecord[];
  entries: ActivityEntry[];
}

/**
 * Sets the scooty's current km. Any pending free service whose km target has been reached
 * becomes due today, even when its month-based date is still in the future.
 */
export function applyOdometer(
  db: RideCareDatabase,
  scootyId: string,
  km: number,
  today: string
): OdometerUpdate | null {
  const scooty = db.scooties.find((s) => s.id === scootyId);
  if (!scooty) return null;

  const updatedScooty: Scooty = { ...scooty, last_km: km, km_updated_at: today };
  const dueNow: ServiceRecord[] = [];
  const services = db.services.map((svc) => {
    if (
      svc.scooty_id === scootyId &&
      svc.status === "pending" &&
      km >= svc.km_target &&
      svc.due_date > today
    ) {
      const pulled = { ...svc, due_date: today, km_triggered: true };
      dueNow.push(pulled);
      return pulled;
    }
    return svc;
  });

  const entries: ActivityEntry[] = [
    makeActivity({
      customer_id: scooty.customer_id,
      scooty_id: scootyId,
      kind: "odometer",
      title: `Odometer set to ${km.toLocaleString("en-IN")} km`,
      detail:
        km === scooty.last_km
          ? "No change from the previous reading."
          : `Previously ${scooty.last_km.toLocaleString("en-IN")} km.`,
    }),
    ...dueNow.map((svc) =>
      makeActivity({
        customer_id: scooty.customer_id,
        scooty_id: scootyId,
        kind: "service_due_km",
        title: `Free service ${svc.number} is due now`,
        detail: `${svc.km_target.toLocaleString("en-IN")} km reached before the month date.`,
      })
    ),
  ];

  return {
    db: {
      ...db,
      scooties: db.scooties.map((s) => (s.id === scootyId ? updatedScooty : s)),
      services,
      activity: [...entries, ...db.activity],
    },
    scooty: updatedScooty,
    previousKm: scooty.last_km,
    dueNow,
    entries,
  };
}

export interface TimelineItem {
  id: string;
  at: string; // ISO timestamp or date-only (sorted by this)
  hasTime: boolean;
  kind:
    | "delivery"
    | "service_done"
    | "service_paid"
    | "service_void"
    | "message"
    | ActivityKind;
  title: string;
  detail: string;
}

const dateOnlyAt = (date: string) => `${date}T00:00:00+05:30`;

/** Everything that happened for one customer, newest first. */
export function buildTimeline(db: RideCareDatabase, customerId: string): TimelineItem[] {
  const items: TimelineItem[] = [];
  const scooties = db.scooties.filter((s) => s.customer_id === customerId);
  const scootyIds = new Set(scooties.map((s) => s.id));

  for (const sc of scooties) {
    items.push({
      id: `delivery-${sc.id}`,
      at: dateOnlyAt(sc.delivery_date),
      hasTime: false,
      kind: "delivery",
      title: `${sc.model} delivered`,
      detail: sc.reg_no ? `Reg. ${sc.reg_no}` : "Registration pending",
    });
  }

  for (const svc of db.services) {
    if (!scootyIds.has(svc.scooty_id)) continue;
    if (svc.done_date && (svc.status === "done" || svc.status === "paid")) {
      items.push({
        id: `svc-${svc.id}`,
        at: dateOnlyAt(svc.done_date),
        hasTime: false,
        kind: svc.status === "paid" ? "service_paid" : "service_done",
        title:
          svc.status === "paid"
            ? `Service ${svc.number} done after the grace period`
            : `Free service ${svc.number} done`,
        detail: `${(svc.km_at_service ?? svc.km_target).toLocaleString("en-IN")} km${
          svc.status === "paid" ? ` · ${formatRupees(svc.charge || 100)} paid` : ""
        }`,
      });
    } else if (svc.status === "void") {
      items.push({
        id: `void-${svc.id}`,
        at: dateOnlyAt(addDays(getGraceEndDate(svc.due_date), 1)),
        hasTime: false,
        kind: "service_void",
        title: `Free service ${svc.number} lapsed`,
        detail: `Grace ended ${getGraceEndDate(svc.due_date)}. ${formatRupees(100)} applies.`,
      });
    }
  }

  for (const a of db.activity) {
    if (a.customer_id !== customerId) continue;
    items.push({
      id: a.id,
      at: a.occurred_at,
      hasTime: true,
      kind: a.kind,
      title: a.title,
      detail: a.detail,
    });
  }

  for (const r of db.reminders) {
    if (r.customer_id !== customerId || r.status !== "sent" || !r.sent_at) continue;
    const meta = REMINDER_TYPE_META[r.type];
    items.push({
      id: `msg-${r.id}`,
      at: r.sent_at,
      hasTime: true,
      kind: "message",
      title: `${meta.label} message sent`,
      detail: r.channel ? `Via ${r.channel}` : "Marked sent",
    });
  }

  return items.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
}
