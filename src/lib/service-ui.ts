import type { ServiceRecord } from "@/types/ridecare";
import type { BadgeVariant } from "@/components/ui/badge";
import { computeServiceState } from "@/lib/schedule";
import { formatShortDate } from "@/lib/utils";

export interface ServiceDescriptor {
  label: string;
  variant: BadgeVariant;
  state: ReturnType<typeof computeServiceState>;
}

export function describeService(svc: ServiceRecord, today: string): ServiceDescriptor {
  const state = computeServiceState(svc, today);
  switch (state.effectiveStatus) {
    case "done":
      return { label: "Done", variant: "emerald", state };
    case "paid":
      return { label: "Paid ₹100", variant: "slate", state };
    case "void":
      return { label: "Void · ₹100", variant: "rose", state };
    case "due_today":
      return { label: "Due today", variant: "amber", state };
    case "grace":
      return { label: `Grace · ${state.graceDaysLeft}d left`, variant: "amber", state };
    default:
      return {
        label:
          state.daysUntilDue <= 7
            ? `In ${state.daysUntilDue}d`
            : `Due ${formatShortDate(svc.due_date)}`,
        variant: state.daysUntilDue <= 7 ? "sky" : "emerald",
        state,
      };
  }
}

/** The service that matters most right now: next pending one (then lapsed, then the last), else the last. */
export function focusService(services: ServiceRecord[]): ServiceRecord | undefined {
  const sorted = [...services].sort((a, b) => a.number - b.number);
  return (
    sorted.find((s) => s.status === "pending") ??
    sorted.find((s) => s.status === "void") ??
    sorted[sorted.length - 1]
  );
}
