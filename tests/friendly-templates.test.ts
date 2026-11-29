import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import {
  DEFAULT_TEMPLATES,
  buildCombinedMessage,
  emailSubjectFor,
  mergeDefaultTemplates,
  renderBilingualMessage,
  splitBilingualMessage,
} from "@/lib/templates";
import { LEGACY_TEMPLATE_TEXTS } from "@/lib/legacy-templates";
import { FESTIVAL_PRESETS } from "@/lib/festivals";
import { buildSmsUrl, buildWhatsAppUrl, estimateSms } from "@/lib/utils";
import type { AppSettings, MessageTemplate, ReminderType } from "@/types/ridecare";

const SETTINGS: AppSettings = {
  id: "default",
  owner_name: "Picklu",
  business_name: "RideCare Motors",
  sender_email: "owner@ridecare.example",
  google_review_link: "https://g.page/r/real-showroom/review",
  booking_link: "https://ridecare.in/book",
  updated_at: "2026-01-01T00:00:00.000Z",
};
const NOW = "2026-07-01T00:00:00.000Z";
const TEMPLATES: MessageTemplate[] = DEFAULT_TEMPLATES.map((t) => ({ ...t, updated_at: NOW }));

const ctx = (settings = SETTINGS) => ({
  customer_name: "Anita Roy",
  model: "Honda Activa 6G",
  service_number: 2,
  km_target: 1000,
  due_date: "2026-07-10",
  grace_end_date: "2026-07-20",
  emi_date: "2026-07-05",
  company: "Bajaj Finance",
  emi_amount: 3250,
  emi_no: 2,
  tenure: 12,
  next_service_number: 3,
  next_km_target: 1500,
  next_due_date: "2026-08-10",
  settings,
});

const emojiCount = (t: string) => (t.match(/\p{Extended_Pictographic}/gu) ?? []).length;
const tokens = (t: string) => [...t.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

test("U. Every built-in template is bilingual, warm, and has 1 to 3 emojis per language block", () => {
  assert.equal(DEFAULT_TEMPLATES.length, 14);
  for (const t of DEFAULT_TEMPLATES) {
    const rendered = renderBilingualMessage(TEMPLATES, t.type as ReminderType, ctx());
    const { en, bn } = splitBilingualMessage(rendered);
    assert.ok(en && bn, `${t.type} has both languages`);
    assert.ok(rendered.indexOf("বাংলা:") > rendered.indexOf(en.slice(0, 10)), `${t.type} English first`);
    for (const [lang, block] of [["EN", en], ["BN", bn]] as const) {
      const n = emojiCount(block);
      assert.ok(n >= 1 && n <= 3, `${t.type} ${lang} has ${n} emojis`);
      assert.doesNotMatch(block, /\{\w+\}|undefined|NaN/, `${t.type} ${lang} resolved`);
      assert.doesNotMatch(block, /\s{3,}/);
    }
  }
});

test("V. Rewrite keeps every placeholder: same tokens per language as the previous text", () => {
  for (const legacy of LEGACY_TEMPLATE_TEXTS) {
    const now = DEFAULT_TEMPLATES.find((d) => d.type === legacy.type)!;
    const strip = (a: string[], drop: string[]) => a.filter((x) => !drop.includes(x));
    // The friendly version may add the customer name and a single greeting, never drop a fact.
    for (const k of ["text_en", "text_bn"] as const) {
      const oldTokens = new Set(tokens(legacy[k]));
      const newTokens = new Set(tokens(now[k]));
      for (const tk of oldTokens) assert.ok(newTokens.has(tk), `${legacy.type}.${k} lost {${tk}}`);
      assert.deepEqual(strip([...newTokens], ["customer_name", "business_name", "model"]).filter((x) => !oldTokens.has(x)), [], `${legacy.type}.${k} gained unexpected tokens`);
    }
  }
});

test("W. Facts render exactly: name, dates, km, amounts, links, the 100 rupee charge", () => {
  const r = (type: ReminderType) => renderBilingualMessage(TEMPLATES, type, ctx());
  const void_ = r("service_void");
  assert.match(void_, /Anita Roy/);
  assert.match(void_, /Free Service #2/);
  assert.match(void_, /₹100/);
  assert.match(void_, /₹১০০/);
  assert.match(void_, /https:\/\/ridecare\.in\/book/);
  const grace = r("service_grace_ending");
  assert.match(grace, /20 Jul 2026/);
  assert.match(grace, /₹100/);
  const due = r("service_due");
  assert.match(due, /10 Jul 2026/);
  assert.match(due, /1000 km/);
  assert.match(due, /20 Jul 2026/);
  const emi = r("emi_reminder");
  assert.match(emi, /₹3,250/);
  assert.match(emi, /EMI 2 of 12/);
  assert.match(emi, /5 Jul 2026/);
  assert.match(emi, /Bajaj Finance/);
  assert.match(r("google_review_service"), /https:\/\/g\.page\/r\/real-showroom\/review/);
  assert.match(r("service_reminder_7d"), /#2 \(1000 km\)/);
});

test("X. Tone: no pushy or scary wording on EMI, grace or void messages", () => {
  const scary = /urgent|immediately|LAST|penalt|late charge|avoid|must|warning|জরুরি|দ্রুত|জরিমানা|সতর্ক/;
  for (const type of ["emi_reminder", "service_grace_ending", "service_void", "service_due"] as const) {
    const t = DEFAULT_TEMPLATES.find((d) => d.type === type)!;
    assert.doesNotMatch(t.text_en, scary, `${type} EN`);
    assert.doesNotMatch(t.text_bn, scary, `${type} BN`);
  }
  assert.match(DEFAULT_TEMPLATES.find((d) => d.type === "service_void")!.text_en, /always happy/);
});

test("Y. Missing links still read cleanly with emojis (no dangling colon, no empty link line)", () => {
  const none = { ...SETTINGS, google_review_link: "", booking_link: "" };
  for (const t of DEFAULT_TEMPLATES) {
    const rendered = renderBilingualMessage(TEMPLATES, t.type as ReminderType, ctx(none));
    const { en, bn } = splitBilingualMessage(rendered);
    for (const block of [en, bn]) {
      assert.doesNotMatch(block, /:\s*$/m, `${t.type} dangling colon`);
      assert.doesNotMatch(block, /\{|\}|https?:/);
      assert.ok(emojiCount(block) >= 1 && emojiCount(block) <= 3, `${t.type} emojis`);
    }
  }
  const booking = renderBilingualMessage(TEMPLATES, "service_due", ctx(none));
  assert.match(booking, /visit or call our showroom/i);
  assert.match(booking, /শোরুমে এসে বা ফোন করে/);
});

test("Z. WhatsApp, SMS and email carry emojis intact; SMS cost is reported honestly", () => {
  for (const t of DEFAULT_TEMPLATES) {
    const msg = renderBilingualMessage(TEMPLATES, t.type as ReminderType, ctx());
    const wa = buildWhatsAppUrl("9830012345", msg);
    const sms = buildSmsUrl("9830012345", msg);
    assert.equal(decodeURIComponent(wa.split("?text=")[1]), msg, `${t.type} WhatsApp round trip`);
    assert.equal(decodeURIComponent(sms.split("?body=")[1]), msg, `${t.type} SMS round trip`);
    assert.match(wa, /%F0%9F|%E2%9C|%E2%AD/, `${t.type} emoji percent-encoded as UTF-8`);
    // Bilingual messages were already UCS-2 because of Bengali; emojis must not change the encoding.
    const withEmoji = estimateSms(msg);
    const withoutEmoji = estimateSms(msg.replace(/\p{Extended_Pictographic}/gu, ""));
    assert.equal(withEmoji.encoding, "UCS-2");
    assert.equal(withoutEmoji.encoding, "UCS-2");
    assert.ok(withEmoji.units - withoutEmoji.units <= 14, `${t.type} emoji overhead ${withEmoji.units - withoutEmoji.units}`);
    assert.ok(withEmoji.parts - withoutEmoji.parts <= 1, `${t.type} adds at most one SMS part`);
  }
  assert.deepEqual(estimateSms("Hello there"), { encoding: "GSM-7", units: 11, parts: 1 });
  assert.equal(estimateSms("Hello 😊").encoding, "UCS-2");
  assert.equal(estimateSms("😊".repeat(35)).parts, 1);
  assert.equal(estimateSms("😊".repeat(36)).parts, 2);
});

test("AA. Email subjects are friendly and led by the business name", () => {
  assert.equal(emailSubjectFor("emi_reminder", "RideCare Motors"), "RideCare Motors — 📅 A friendly EMI reminder");
  assert.equal(emailSubjectFor("birthday_wish", "RideCare Motors"), "RideCare Motors — 🎂 Happy Birthday!");
  assert.equal(emailSubjectFor("service_void", "RideCare Motors"), "RideCare Motors — 🙏 About your free service");
  assert.equal(emailSubjectFor("delivery_thanks", "RideCare Motors", 3), "RideCare Motors — 3 updates for you 😊");
  for (const t of DEFAULT_TEMPLATES) assert.match(emailSubjectFor(t.type, "X"), /\p{Extended_Pictographic}/u, t.type);
  assert.match(emailSubjectFor("something_new", "X"), /😊/u);
});

test("AB. Combined message drops the repeated greeting even when it has an emoji", () => {
  const msgs = (["service_due", "emi_reminder"] as const).map((t) => renderBilingualMessage(TEMPLATES, t, ctx()));
  const combined = buildCombinedMessage("Anita Roy", "RideCare Motors", msgs);
  const { en, bn } = splitBilingualMessage(combined);
  assert.match(en, /^Hi Anita Roy 😊 2 updates from RideCare Motors:/);
  assert.match(bn, /^নমস্কার Anita Roy 🙏 RideCare Motors থেকে ২টি বার্তা:/);
  assert.equal((en.match(/Anita Roy/g) ?? []).length, 1, "name appears once in the English block");
  assert.equal((bn.match(/Anita Roy/g) ?? []).length, 1, "name appears once in the Bengali block");
  assert.match(en, /1\. Free Service #2/);
  assert.match(en, /2\. A friendly note/);
});

test("AC. Stored templates: untouched owner edits stay, never-edited old defaults are upgraded", () => {
  const stored: MessageTemplate[] = LEGACY_TEMPLATE_TEXTS.map((l) => ({ type: l.type as ReminderType, label: l.type, text_en: l.text_en, text_bn: l.text_bn, updated_at: "2026-01-01T00:00:00.000Z" }));
  const edited = stored.map((t) => (t.type === "birthday_wish" ? { ...t, text_en: t.text_en + " Enjoy your cake!" } : t));
  const bnOnlyEdit = edited.map((t) => (t.type === "emi_reminder" ? { ...t, text_bn: t.text_bn + " ধন্যবাদ।" } : t));
  const merged = mergeDefaultTemplates(bnOnlyEdit, NOW);

  for (const t of merged) {
    const def = DEFAULT_TEMPLATES.find((d) => d.type === t.type)!;
    if (t.type === "birthday_wish" || t.type === "emi_reminder") continue;
    assert.equal(t.text_en, def.text_en, `${t.type} upgraded (EN)`);
    assert.equal(t.text_bn, def.text_bn, `${t.type} upgraded (BN)`);
    assert.equal(t.updated_at, NOW);
  }
  const bday = merged.find((t) => t.type === "birthday_wish")!;
  assert.ok(bday.text_en.endsWith("Enjoy your cake!"), "customised English kept");
  assert.equal(bday.text_bn, LEGACY_TEMPLATE_TEXTS.find((l) => l.type === "birthday_wish")!.text_bn);
  assert.equal(bday.updated_at, "2026-01-01T00:00:00.000Z");
  const emi = merged.find((t) => t.type === "emi_reminder")!;
  assert.ok(emi.text_bn.endsWith("ধন্যবাদ।"), "a Bengali-only edit also counts as customised");

  assert.equal(mergeDefaultTemplates(merged, NOW), merged, "second pass is a no-op");
  assert.equal(mergeDefaultTemplates(TEMPLATES, NOW), TEMPLATES, "already current stays the same list");
});

test("AD. Migration 010 matches the code: every changed template has old and new text and no deletes", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/010_friendly_message_templates.sql", import.meta.url), "utf8");
  assert.doesNotMatch(sql, /\bdelete\b|\bdrop\b|\btruncate\b/i);
  for (const l of LEGACY_TEMPLATE_TEXTS) {
    const now = DEFAULT_TEMPLATES.find((d) => d.type === l.type)!;
    assert.ok(sql.includes(`$new_en$${now.text_en}$new_en$`), `${l.type} new EN`);
    assert.ok(sql.includes(`$new_bn$${now.text_bn}$new_bn$`), `${l.type} new BN`);
    assert.ok(sql.includes(`$old_en$${l.text_en}$old_en$`), `${l.type} old EN guard`);
    assert.ok(sql.includes(`$old_bn$${l.text_bn}$old_bn$`), `${l.type} old BN guard`);
    assert.ok(sql.includes(`where type = '${l.type}'`));
  }
});

test("AE. Festival presets are warm, bilingual and keep their placeholders", () => {
  for (const f of FESTIVAL_PRESETS) {
    for (const [lang, text] of [["EN", f.text_en], ["BN", f.text_bn]] as const) {
      const n = emojiCount(text);
      assert.ok(n >= 1 && n <= 3, `${f.id} ${lang} emojis ${n}`);
      assert.ok(text.includes("{customer_name}") && text.includes("{business_name}"), `${f.id} ${lang} placeholders`);
    }
  }
});
