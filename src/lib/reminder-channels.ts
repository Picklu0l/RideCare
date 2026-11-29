import type { Reminder } from "@/types/ridecare";

export type UsedChannel = "whatsapp" | "sms" | "email";

export const USED_CHANNELS: UsedChannel[] = ["whatsapp", "sms", "email"];

const CHANNEL_BADGE_LABEL: Record<UsedChannel, string> = {
  whatsapp: "WhatsApp opened",
  sms: "SMS opened",
  email: "Email sent",
};

export function channelBadgeLabel(channel: UsedChannel): string {
  return CHANNEL_BADGE_LABEL[channel];
}

export function channelLog(
  rem: Pick<Reminder, "channel_log"> & Partial<Pick<Reminder, "opened_at" | "opened_channel">>
): Partial<Record<UsedChannel, string>> {
  const log: Partial<Record<UsedChannel, string>> =
    rem.channel_log && typeof rem.channel_log === "object" ? { ...rem.channel_log } : {};
  const legacy = rem.opened_channel;
  if (rem.opened_at && (legacy === "whatsapp" || legacy === "sms") && !log[legacy]) {
    log[legacy] = rem.opened_at;
  }
  return log;
}

/** The channels already used for a reminder, in a stable order, with when each was used. */
export function usedChannels(
  rem: Pick<Reminder, "channel_log">
): Array<{ channel: UsedChannel; at: string; label: string }> {
  const log = channelLog(rem);
  return USED_CHANNELS.filter((c) => !!log[c]).map((channel) => ({
    channel,
    at: log[channel] as string,
    label: CHANNEL_BADGE_LABEL[channel],
  }));
}

/** Records a channel use. Never changes the reminder status. */
export function withChannelUsed<T extends Pick<Reminder, "channel_log">>(
  rem: T,
  channel: UsedChannel,
  at: string
): T {
  return { ...rem, channel_log: { ...channelLog(rem), [channel]: at } };
}

/** The most recently used channel, used when the owner taps Mark sent. */
export function latestChannel(rem: Pick<Reminder, "channel_log">): UsedChannel | null {
  const used = usedChannels(rem);
  if (used.length === 0) return null;
  return [...used].sort((a, b) => Date.parse(b.at) - Date.parse(a.at))[0].channel;
}

export interface ReminderBuckets {
  send: Reminder[];
  upcoming: Reminder[];
  done: Reminder[];
}

/**
 * Splits reminders for the Messages screen. Only the status decides: pending reminders stay
 * in "send" (due) or "upcoming" no matter which channels were opened; sent and skipped are done.
 */
export function bucketReminders(reminders: Reminder[], today: string): ReminderBuckets {
  const buckets: ReminderBuckets = { send: [], upcoming: [], done: [] };
  for (const r of reminders) {
    if (r.status !== "pending") buckets.done.push(r);
    else if (r.due_date > today) buckets.upcoming.push(r);
    else buckets.send.push(r);
  }
  return buckets;
}

/** The daily cron emails a due reminder once. It logs the send but never changes the status. */
export function isDueForAutoEmail(rem: Reminder, today: string): boolean {
  return rem.status === "pending" && rem.due_date === today && !channelLog(rem).email;
}
