import type { RideCareDatabase } from "@/types/ridecare";
import { getReminderMeta } from "@/lib/templates";
import { dateInIndia } from "@/lib/utils";

function csvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? "" : String(value);
  // Neutralize spreadsheet formula injection when opened in Excel / Sheets
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replaceAll('"', '""')}"`;
  }
  return safe;
}

function toCsv(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
  const lines = [headers.map(csvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(csvCell).join(","));
  }
  // UTF-8 BOM so Excel displays ₹ and বাংলা cleanly
  return `\uFEFF${lines.join("\r\n")}`;
}

export function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function buildCustomersCsv(db: RideCareDatabase): string {
  const scootyByCustomer = new Map(db.scooties.map((s) => [s.customer_id, s]));
  const servicesByScooty = new Map<string, typeof db.services>();
  for (const svc of db.services) {
    const arr = servicesByScooty.get(svc.scooty_id);
    if (arr) arr.push(svc);
    else servicesByScooty.set(svc.scooty_id, [svc]);
  }
  const activeLoanByCustomer = new Map(
    db.loans.filter((l) => l.status === "active").map((l) => [l.customer_id, l])
  );

  const headers = [
    "Customer Name",
    "Phone",
    "Email",
    "Address",
    "DOB",
    "Customer Since (IST)",
    "Scooty Model",
    "Delivery Date",
    "Odometer (km)",
    "Service 1",
    "Service 2",
    "Service 3",
    "Active Loan",
    "Next EMI Date",
    "Notes",
  ];

  const rows = db.customers.map((c) => {
    const sc = scootyByCustomer.get(c.id);
    const svcs = sc
      ? [...(servicesByScooty.get(sc.id) ?? [])].sort((a, b) => a.number - b.number)
      : [];
    const fmtSvc = (n: 1 | 2 | 3) => {
      const s = svcs.find((x) => x.number === n);
      if (!s) return "";
      if (s.status === "done") return `Done (${s.done_date || s.due_date})`;
      if (s.status === "paid") return `Paid ₹${s.charge || 100} (${s.done_date || s.due_date})`;
      if (s.status === "void") return `Void (${s.due_date})`;
      return `Due ${s.due_date}`;
    };
    const loan = activeLoanByCustomer.get(c.id);
    return [
      c.name,
      c.phone,
      c.email || "",
      c.address || "",
      c.dob || "",
      dateInIndia(c.created_at),
      sc?.model || "",
      sc?.delivery_date || "",
      sc?.last_km ?? "",
      fmtSvc(1),
      fmtSvc(2),
      fmtSvc(3),
      loan ? `${loan.company} ₹${loan.emi_amount} (${loan.emis_paid}/${loan.tenure_months})` : "",
      loan?.next_emi_date || "",
      c.notes || "",
    ];
  });

  return toCsv(headers, rows);
}

export function buildLoansCsv(db: RideCareDatabase): string {
  const customerById = new Map(db.customers.map((c) => [c.id, c]));
  const scootyById = new Map(db.scooties.map((s) => [s.id, s]));

  const headers = [
    "Customer Name",
    "Phone",
    "Scooty Model",
    "Finance Company",
    "EMI Amount (INR)",
    "Tenure (Months)",
    "EMIs Paid",
    "Remaining EMIs",
    "Next EMI Date",
    "Status",
    "Created (IST)",
  ];

  const rows = db.loans.map((l) => {
    const c = customerById.get(l.customer_id);
    const sc = l.scooty_id ? scootyById.get(l.scooty_id) : undefined;
    return [
      c?.name || "Customer",
      c?.phone || "",
      sc?.model || "",
      l.company,
      l.emi_amount,
      l.tenure_months,
      l.emis_paid,
      Math.max(0, l.tenure_months - l.emis_paid),
      l.next_emi_date,
      l.status,
      dateInIndia(l.created_at),
    ];
  });

  return toCsv(headers, rows);
}

export function buildRemindersCsv(db: RideCareDatabase): string {
  const customerById = new Map(db.customers.map((c) => [c.id, c]));

  const headers = [
    "Due Date",
    "Customer Name",
    "Phone",
    "Email",
    "Type",
    "Status",
    "Channel",
    "Sent At",
    "Message (EN + BN)",
  ];

  const rows = [...db.reminders]
    .sort((a, b) => b.due_date.localeCompare(a.due_date))
    .map((r) => {
      const c = customerById.get(r.customer_id);
      return [
        r.due_date,
        c?.name || "Customer",
        c?.phone || "",
        c?.email || "",
        getReminderMeta(r.type).label,
        r.status,
        r.channel || "",
        r.sent_at ? dateInIndia(r.sent_at) : "",
        r.message_text,
      ];
    });

  return toCsv(headers, rows);
}

export function buildFullJsonBackup(db: RideCareDatabase, today: string): string {
  return JSON.stringify(
    {
      exported_at: new Date().toISOString(),
      exported_date_ist: today,
      version: 1,
      data: db,
    },
    null,
    2
  );
}
