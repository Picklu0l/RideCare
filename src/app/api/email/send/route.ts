import { NextRequest, NextResponse } from "next/server";
import { isGmailConfigured, sendRideCareEmail } from "@/lib/mailer";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { verifyRideCareOwner } from "@/lib/supabase/owner";
import { readLocalDb, writeLocalDb } from "@/lib/local-db";
import { emailSubjectFor } from "@/lib/templates";
import { withChannelUsed } from "@/lib/reminder-channels";
import { effectiveSenderEmail } from "@/lib/utils";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      reminderId?: string;
      reminderIds?: string[];
      subject?: string;
      messageText?: string;
    };

    const supabaseMode = isSupabaseConfigured();

    if (supabaseMode) {
      const supabase = await createSupabaseServerClient();
      const isOwner = await verifyRideCareOwner(supabase);
      if (!isOwner) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
      }

      if (!isGmailConfigured()) {
        return NextResponse.json(
          {
            error:
              "Gmail SMTP is not configured. Set GMAIL_USER and GMAIL_APP_PASSWORD in environment variables.",
          },
          { status: 400 }
        );
      }

      const ids = body.reminderIds?.length
        ? body.reminderIds
        : body.reminderId
        ? [body.reminderId]
        : [];

      if (ids.length === 0) {
        return NextResponse.json(
          { error: "reminderId is required to send an email." },
          { status: 400 }
        );
      }

      let businessName = "RideCare Motors";
      let senderEmail: string | undefined;

      const { data: settingsRow } = await supabase
        .from("settings")
        .select("*")
        .eq("id", "default")
        .single();
      if (settingsRow) {
        businessName = settingsRow.business_name || businessName;
        senderEmail = effectiveSenderEmail(settingsRow.sender_email) || undefined;
      }

      const { data: rows, error: remErr } = await supabase
        .from("reminders")
        .select("*, customers(name, email)")
        .in("id", ids);

      if (remErr || !rows || rows.length === 0) {
        return NextResponse.json({ error: "Reminder not found" }, { status: 404 });
      }

      const customerIds = new Set(rows.map((r) => r.customer_id));
      if (customerIds.size > 1) {
        return NextResponse.json(
          { error: "All reminders in one email must belong to the same customer." },
          { status: 400 }
        );
      }

      const first = rows[0];
      const cust = first.customers as { name?: string; email?: string | null } | null;
      const recipient = cust?.email || undefined;

      if (!recipient) {
        return NextResponse.json(
          { error: "Customer has no email address on file." },
          { status: 400 }
        );
      }

      const messageText = body.messageText || first.message_text;
      if (!messageText) {
        return NextResponse.json({ error: "Message text is required." }, { status: 400 });
      }

      const subject = body.subject || emailSubjectFor(first.type, businessName, rows.length);

      const mailRes = await sendRideCareEmail({
        to: recipient,
        subject,
        messageText,
        businessName,
        replyTo: senderEmail,
      });

      const nowIso = new Date().toISOString();
      const { error: mergeErr } = await supabase.rpc("merge_reminder_channel_log", {
        p_ids: rows.map((r) => r.id),
        p_channel: "email",
        p_used_at: nowIso,
      });
      if (mergeErr) {
        return NextResponse.json({ error: mergeErr.message }, { status: 500 });
      }
      if (rows.length === 1 && messageText !== first.message_text) {
        const { error: msgErr } = await supabase
          .from("reminders")
          .update({ message_text: messageText })
          .eq("id", first.id);
        if (msgErr) {
          return NextResponse.json({ error: msgErr.message }, { status: 500 });
        }
      }

      return NextResponse.json({ ok: true, ...mailRes });
    }

    // Local Demo Mode
    const db = readLocalDb();
    const ids = body.reminderIds?.length
      ? body.reminderIds
      : body.reminderId
      ? [body.reminderId]
      : [];

    if (ids.length === 0) {
      return NextResponse.json({ error: "reminderId is required." }, { status: 400 });
    }

    const targets = db.reminders.filter((r) => ids.includes(r.id));
    if (targets.length === 0) {
      return NextResponse.json({ error: "Reminder not found" }, { status: 404 });
    }
    if (new Set(targets.map((r) => r.customer_id)).size > 1) {
      return NextResponse.json(
        { error: "All reminders in one email must belong to the same customer." },
        { status: 400 }
      );
    }

    const first = targets[0];
    const customer = db.customers.find((c) => c.id === first.customer_id);
    const recipient = customer?.email || undefined;
    const messageText = body.messageText || first.message_text;

    if (!recipient) {
      return NextResponse.json(
        { error: "Customer has no email address on file." },
        { status: 400 }
      );
    }
    if (!messageText) {
      return NextResponse.json({ error: "Message text is required." }, { status: 400 });
    }

    const subject =
      body.subject || emailSubjectFor(first.type, db.settings.business_name, targets.length);

    const mailRes = await sendRideCareEmail({
      to: recipient,
      subject,
      messageText,
      businessName: db.settings.business_name,
      replyTo: effectiveSenderEmail(db.settings.sender_email) || undefined,
    });

    const idSet = new Set(ids);
    const nowIso = new Date().toISOString();
    db.reminders = db.reminders.map((r) =>
      idSet.has(r.id)
        ? {
            ...withChannelUsed(r, "email", nowIso),
            message_text: targets.length === 1 ? messageText : r.message_text,
          }
        : r
    );
    writeLocalDb(db);

    return NextResponse.json({ ok: true, ...mailRes });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send email";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
