import { NextRequest, NextResponse } from "next/server";
import { isGmailConfigured, sendRideCareEmail } from "@/lib/mailer";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { readLocalDb, writeLocalDb } from "@/lib/local-db";
import { REMINDER_TYPE_META } from "@/lib/templates";
import type { ReminderType } from "@/types/ridecare";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      reminderId?: string;
      to?: string;
      subject?: string;
      messageText?: string;
    };

    const supabaseMode = isSupabaseConfigured();

    if (supabaseMode) {
      const supabase = await createSupabaseServerClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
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

      let recipient = body.to;
      let messageText = body.messageText;
      let subject = body.subject;
      let businessName = "RideCare Motors";
      let senderEmail: string | undefined;

      const { data: settingsRow } = await supabase
        .from("settings")
        .select("*")
        .eq("id", "default")
        .single();
      if (settingsRow) {
        businessName = settingsRow.business_name || businessName;
        senderEmail = settingsRow.sender_email || undefined;
      }

      if (body.reminderId) {
        const { data: rem, error: remErr } = await supabase
          .from("reminders")
          .select("*, customers(name, email)")
          .eq("id", body.reminderId)
          .single();

        if (remErr || !rem) {
          return NextResponse.json({ error: "Reminder not found" }, { status: 404 });
        }

        const cust = rem.customers as { name?: string; email?: string | null } | null;
        recipient = recipient || cust?.email || undefined;
        messageText = messageText || rem.message_text;
        const meta = REMINDER_TYPE_META[rem.type as ReminderType];
        subject = subject || `${businessName} — ${meta?.label || "RideCare Reminder"}`;
      }

      if (!recipient) {
        return NextResponse.json(
          { error: "Customer has no email address on file." },
          { status: 400 }
        );
      }
      if (!messageText) {
        return NextResponse.json({ error: "Message text is required." }, { status: 400 });
      }

      const mailRes = await sendRideCareEmail({
        to: recipient,
        subject: subject || `${businessName} Reminder`,
        messageText,
        businessName,
        replyTo: senderEmail,
      });

      if (body.reminderId) {
        await supabase
          .from("reminders")
          .update({
            status: "sent",
            channel: "email",
            sent_at: new Date().toISOString(),
            message_text: messageText,
          })
          .eq("id", body.reminderId);
      }

      return NextResponse.json({ ok: true, ...mailRes });
    }

    // Local Demo Mode
    const db = readLocalDb();
    let recipient = body.to;
    let messageText = body.messageText;
    let subject = body.subject;

    if (body.reminderId) {
      const rem = db.reminders.find((r) => r.id === body.reminderId);
      if (!rem) {
        return NextResponse.json({ error: "Reminder not found" }, { status: 404 });
      }
      const customer = db.customers.find((c) => c.id === rem.customer_id);
      recipient = recipient || customer?.email || undefined;
      messageText = messageText || rem.message_text;
      const meta = REMINDER_TYPE_META[rem.type];
      subject = subject || `${db.settings.business_name} — ${meta?.label || "RideCare Reminder"}`;
    }

    if (!recipient) {
      return NextResponse.json(
        { error: "Customer has no email address on file." },
        { status: 400 }
      );
    }
    if (!messageText) {
      return NextResponse.json({ error: "Message text is required." }, { status: 400 });
    }

    const mailRes = await sendRideCareEmail({
      to: recipient,
      subject: subject || `${db.settings.business_name} Reminder`,
      messageText,
      businessName: db.settings.business_name,
      replyTo: db.settings.sender_email || undefined,
    });

    if (body.reminderId) {
      const nowIso = new Date().toISOString();
      db.reminders = db.reminders.map((r) =>
        r.id === body.reminderId
          ? {
              ...r,
              status: "sent",
              channel: "email",
              sent_at: nowIso,
              message_text: messageText!,
            }
          : r
      );
      writeLocalDb(db);
    }

    return NextResponse.json({ ok: true, ...mailRes });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to send email";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
