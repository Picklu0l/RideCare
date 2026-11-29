import type { Reminder, ReminderType } from "@/types/ridecare";

export interface DailySummary {
  dueToday: number;
  overdue: number;
  total: number;
  title: string;
  body: string;
  url: string;
}

const GROUP_BY_TYPE: Partial<Record<ReminderType, "service" | "emi" | "wish">> = {
  service_reminder_7d: "service",
  service_due: "service",
  service_grace_ending: "service",
  service_void: "service",
  service_completed: "service",
  service_completed_final: "service",
  free_services_complete: "service",
  care_checkup_reminder: "service",
  emi_reminder: "emi",
  birthday_wish: "wish",
  festival_wish: "wish",
};

function plural(n: number, one: string, many: string): string {
  return `${n} ${n === 1 ? one : many}`;
}

export function buildDailySummary(reminders: Reminder[], today: string): DailySummary {
  let dueToday = 0;
  let overdue = 0;
  const groups = { service: 0, emi: 0, wish: 0, other: 0 };

  for (const r of reminders) {
    if (r.status !== "pending" || r.due_date > today) continue;
    if (r.due_date === today) dueToday += 1;
    else overdue += 1;
    groups[GROUP_BY_TYPE[r.type] ?? "other"] += 1;
  }

  const total = dueToday + overdue;
  const parts: string[] = [];
  if (dueToday > 0) parts.push(`${plural(dueToday, "reminder", "reminders")} due today`);
  if (overdue > 0) {
    parts.push(dueToday > 0 ? `${overdue} overdue` : `${plural(overdue, "reminder", "reminders")} overdue`);
  }
  const title = total > 0 ? `🛵 RideCare: ${parts.join(", ")}` : "🛵 RideCare: all caught up";

  const breakdown: string[] = [];
  if (groups.service > 0) breakdown.push(plural(groups.service, "service", "services"));
  if (groups.emi > 0) breakdown.push(`${groups.emi} EMI`);
  if (groups.wish > 0) breakdown.push(plural(groups.wish, "wish", "wishes"));
  if (groups.other > 0) breakdown.push(`${groups.other} other`);
  const body =
    total > 0 ? `${breakdown.join(" · ")}. Tap to open Messages.` : "Nothing is waiting in Messages.";

  return { dueToday, overdue, total, title, body, url: "/messages" };
}
