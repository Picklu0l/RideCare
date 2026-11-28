"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  computeServiceState,
  generateScootyServices,
  runDailyMaintenance,
  type MaintenanceResult,
} from "@/lib/schedule";
import { DEFAULT_TEMPLATES, renderBilingualMessage } from "@/lib/templates";
import { applyOdometer } from "@/lib/activity";
import { makeActivity } from "@/lib/activity-entry";
import { advanceLoanOneCycle, buildLoan, formatRupees, loanProgressLabel } from "@/lib/loan";
import {
  formatDisplayDate,
  generateUuid,
  todayISO,
} from "@/lib/utils";
import type {
  ActivityEntry,
  AddDeliveryInput,
  AppSettings,
  Customer,
  Loan,
  NewLoanInput,
  MessageTemplate,
  Reminder,
  ReminderChannel,
  ReminderStatus,
  ReminderType,
  RideCareDatabase,
  Scooty,
  ServiceRecord,
} from "@/types/ridecare";

export interface ToastMessage {
  id: string;
  title: string;
  description?: string;
  variant?: "default" | "success" | "error";
}

export interface CronRunResponse {
  ok: boolean;
  mode: "supabase" | "demo";
  date: string;
  voidedServicesCount: number;
  rolledLoansCount: number;
  generatedRemindersCount: number;
  gmailConfigured: boolean;
  emailsSent: number;
  emailsSkippedNoAddress: number;
  emailErrors: string[];
}

interface RideCareContextValue {
  db: RideCareDatabase;
  loading: boolean;
  syncing: boolean;
  mode: "supabase" | "demo";
  today: string;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (toast: Omit<ToastMessage, "id">) => void;
  refresh: () => Promise<void>;
  addDelivery: (input: AddDeliveryInput) => Promise<{ customerId: string; scootyId: string }>;
  runAutoCheck: () => Promise<void>;
  updateCustomer: (
    id: string,
    patch: Partial<Pick<Customer, "name" | "phone" | "email" | "address" | "notes">>
  ) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  updateScootyKm: (scootyId: string, lastKm: number) => Promise<void>;
  completeService: (
    serviceId: string,
    opts: { doneDate: string; kmAtService: number; markPaid?: boolean }
  ) => Promise<void>;
  addLoan: (input: NewLoanInput & { customer_id: string; scooty_id: string | null }) => Promise<void>;
  advanceLoanEmi: (loanId: string) => Promise<void>;
  closeLoan: (loanId: string) => Promise<void>;
  updateReminderText: (id: string, messageText: string) => Promise<void>;
  markReminderStatus: (
    id: string,
    status: ReminderStatus,
    channel?: ReminderChannel
  ) => Promise<void>;
  markRemindersStatus: (
    ids: string[],
    status: ReminderStatus,
    channel?: ReminderChannel
  ) => Promise<void>;
  markRemindersOpened: (ids: string[], channel: "whatsapp" | "sms") => Promise<void>;
  sendReminderEmail: (id: string) => Promise<void>;
  createQuickReminder: (
    customerId: string,
    type: ReminderType,
    scootyId?: string
  ) => Promise<Reminder>;
  updateSettings: (
    patch: Partial<
      Pick<
        AppSettings,
        | "owner_name"
        | "business_name"
        | "owner_phone"
        | "sender_email"
        | "google_review_link"
        | "booking_link"
      >
    >
  ) => Promise<void>;
  updateTemplate: (type: ReminderType, textEn: string, textBn: string) => Promise<void>;
  runDailyCron: () => Promise<CronRunResponse | null>;
  resetDemoData: () => Promise<void>;
  addDeliveryOpen: boolean;
  setAddDeliveryOpen: (open: boolean) => void;
  openAddDelivery: () => void;
}

const EMPTY_DB: RideCareDatabase = {
  customers: [],
  scooties: [],
  services: [],
  loans: [],
  reminders: [],
  activity: [],
  templates: DEFAULT_TEMPLATES.map((t) => ({ ...t, updated_at: "" })),
  settings: {
    id: "default",
    owner_name: "Owner",
    business_name: "RideCare Motors",
    owner_phone: "",
    sender_email: "",
    google_review_link: "",
    booking_link: "",
    updated_at: "",
  },
};

const RideCareContext = createContext<RideCareContextValue | null>(null);

export function RideCareProvider({ children }: { children: React.ReactNode }) {
  const supabaseMode = isSupabaseConfigured();
  const mode: "supabase" | "demo" = supabaseMode ? "supabase" : "demo";

  const [db, setDb] = useState<RideCareDatabase>(EMPTY_DB);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [addDeliveryOpen, setAddDeliveryOpen] = useState(false);

  const dbRef = useRef(db);
  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const [today, setToday] = useState(() => todayISO());
  const lastCheckRef = useRef<string>("");

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (toast: Omit<ToastMessage, "id">) => {
      const id = generateUuid();
      setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4200);
    },
    []
  );

  const fetchDatabase = useCallback(
    async (silent = false) => {
      if (silent) {
        await Promise.resolve();
        setSyncing(true);
      }
      try {
        if (!supabaseMode) {
          const res = await fetch("/api/local-db", { cache: "no-store" });
          if (res.ok) {
            const data = (await res.json()) as RideCareDatabase;
            setDb(data);
          }
          return;
        }

        const supabase = createSupabaseBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (!session) return;

        const [
          { data: customers },
          { data: scooties },
          { data: services },
          { data: loans },
          { data: reminders },
          { data: activity },
          { data: templates },
          { data: settingsRows },
        ] = await Promise.all([
          supabase.from("customers").select("*").order("created_at", { ascending: false }),
          supabase.from("scooties").select("*").order("delivery_date", { ascending: false }),
          supabase.from("services").select("*").order("due_date", { ascending: true }),
          supabase.from("loans").select("*").order("next_emi_date", { ascending: true }),
          supabase.from("reminders").select("*").order("due_date", { ascending: false }),
          supabase.from("activity_log").select("*").order("occurred_at", { ascending: false }).limit(500),
          supabase.from("templates").select("*"),
          supabase.from("settings").select("*").limit(1),
        ]);

        const nowIso = new Date().toISOString();
        setDb({
          customers: (customers || []) as Customer[],
          scooties: (scooties || []) as Scooty[],
          services: (services || []) as ServiceRecord[],
          loans: (loans || []) as Loan[],
          reminders: (reminders || []) as Reminder[],
          activity: (activity || []) as ActivityEntry[],
          templates:
            templates && templates.length > 0
              ? (templates as MessageTemplate[])
              : DEFAULT_TEMPLATES.map((t) => ({ ...t, updated_at: nowIso })),
          settings: (settingsRows?.[0] as AppSettings) || EMPTY_DB.settings,
        });
      } catch (err) {
        console.error("RideCare sync error:", err);
      } finally {
        setLoading(false);
        setSyncing(false);
      }
    },
    [supabaseMode]
  );

  const persistLocalDb = useCallback(async (nextDb: RideCareDatabase) => {
    setDb(nextDb);
    const res = await fetch("/api/local-db", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(nextDb),
    });
    if (!res.ok) {
      throw new Error("Failed to save changes locally");
    }
    if (typeof BroadcastChannel !== "undefined") {
      const ch = new BroadcastChannel("ridecare-local-sync");
      ch.postMessage({ type: "updated", ts: Date.now() });
      ch.close();
    }
  }, []);

  const runAutoCheck = useCallback(async () => {
    const date = todayISO();
    lastCheckRef.current = date;
    setToday(date);
    try {
      await fetch("/api/cron/daily?scope=maintenance", { method: "POST" });
    } catch {
      // Auto-check is best effort; the next load or the daily cron retries.
    }
  }, []);

  // Initial load + focus refetch + realtime subscription / broadcast channel
  useEffect(() => {
    void Promise.resolve().then(async () => {
      await runAutoCheck();
      await fetchDatabase(false);
    });

    const syncOnReturn = async () => {
      if (lastCheckRef.current !== todayISO()) {
        await runAutoCheck();
      }
      await fetchDatabase(true);
    };
    const onFocus = () => {
      void syncOnReturn();
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        void syncOnReturn();
      }
    };

    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);

    let cleanupRealtime = () => {};

    if (supabaseMode) {
      const supabase = createSupabaseBrowserClient();
      const channel = supabase
        .channel("ridecare-realtime-all")
        .on(
          "postgres_changes",
          { event: "*", schema: "public" },
          () => {
            fetchDatabase(true);
          }
        )
        .subscribe();
      cleanupRealtime = () => {
        supabase.removeChannel(channel);
      };
    } else if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel("ridecare-local-sync");
      bc.onmessage = () => {
        fetchDatabase(true);
      };
      cleanupRealtime = () => bc.close();
    }

    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      cleanupRealtime();
    };
  }, [fetchDatabase, runAutoCheck, supabaseMode]);

  const openAddDelivery = useCallback(() => {
    setAddDeliveryOpen(true);
  }, []);

  const pushMaintenanceToSupabase = useCallback(async (result: MaintenanceResult) => {
    const supabase = createSupabaseBrowserClient();
    for (const id of result.voidedServiceIds) {
      await supabase.from("services").update({ status: "void", charge: 100 }).eq("id", id);
    }
    for (const loan of result.rolledLoans) {
      await supabase
        .from("loans")
        .update({
          next_emi_date: loan.next_emi_date,
          emis_paid: loan.emis_paid,
          status: loan.status,
        })
        .eq("id", loan.id);
    }
    if (result.addedActivity.length > 0) {
      await supabase.from("activity_log").insert(result.addedActivity);
    }
    if (result.removedReminderIds.length > 0) {
      await supabase.from("reminders").delete().in("id", result.removedReminderIds);
    }
    if (result.addedReminders.length > 0) {
      await supabase.from("reminders").insert(result.addedReminders);
    }
  }, []);

  const addDelivery = useCallback(
    async (input: AddDeliveryInput) => {
      const current = dbRef.current;
      const nowIso = new Date().toISOString();

      const customer: Customer = {
        id: generateUuid(),
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() || null,
        address: null,
        notes: "",
        created_at: nowIso,
      };

      const scooty: Scooty = {
        id: generateUuid(),
        customer_id: customer.id,
        model: input.model.trim(),
        reg_no: (input.reg_no || "").trim().toUpperCase(),
        chassis_no: (input.chassis_no || "").trim().toUpperCase(),
        delivery_date: input.delivery_date,
        last_km: 0,
        notes: "",
        created_at: nowIso,
      };

      const newServices = generateScootyServices(scooty.id, scooty.delivery_date);

      let newLoan: Loan | null = null;
      if (input.hasLoan && input.loan) {
        newLoan = buildLoan(
          { id: generateUuid(), customer_id: customer.id, scooty_id: scooty.id, created_at: nowIso },
          input.loan
        );
      }

      const loanEntry = newLoan
        ? makeActivity({
            customer_id: customer.id,
            scooty_id: scooty.id,
            kind: "loan_added",
            title: `${newLoan.company} loan added`,
            detail: `${formatRupees(newLoan.emi_amount)} a month for ${newLoan.tenure_months} months`,
          })
        : null;

      const candidate: RideCareDatabase = {
        ...current,
        customers: [customer, ...current.customers],
        scooties: [scooty, ...current.scooties],
        services: [...current.services, ...newServices],
        loans: newLoan ? [newLoan, ...current.loans] : current.loans,
        activity: loanEntry ? [loanEntry, ...current.activity] : current.activity,
      };
      const { db: nextDb, result } = runDailyMaintenance(candidate, todayISO());

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.from("customers").insert(customer);
        if (error) throw error;
        const { error: scErr } = await supabase.from("scooties").insert(scooty);
        if (scErr) throw scErr;
        const { error: svErr } = await supabase.from("services").insert(newServices);
        if (svErr) throw svErr;
        if (newLoan) {
          const { error: lnErr } = await supabase.from("loans").insert(newLoan);
          if (lnErr) throw lnErr;
          if (loanEntry) await supabase.from("activity_log").insert(loanEntry);
        }
        await pushMaintenanceToSupabase(result);
      }

      notify({
        title: "Delivery added",
        description: `${customer.name} · ${scooty.model}. Free services and ${result.generatedRemindersCount} reminders scheduled.`,
        variant: "success",
      });

      return { customerId: customer.id, scootyId: scooty.id };
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, supabaseMode]
  );

  const updateCustomer = useCallback(
    async (
      id: string,
      patch: Partial<Pick<Customer, "name" | "phone" | "email" | "address" | "notes">>
    ) => {
      const current = dbRef.current;
      const nextDb: RideCareDatabase = {
        ...current,
        customers: current.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      };
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.from("customers").update(patch).eq("id", id);
        if (error) throw error;
      }
      notify({ title: "Customer updated", variant: "success" });
    },
    [notify, persistLocalDb, supabaseMode]
  );

  const deleteCustomer = useCallback(
    async (id: string) => {
      const current = dbRef.current;
      const scootyIds = new Set(
        current.scooties.filter((s) => s.customer_id === id).map((s) => s.id)
      );
      const nextDb: RideCareDatabase = {
        ...current,
        customers: current.customers.filter((c) => c.id !== id),
        scooties: current.scooties.filter((s) => s.customer_id !== id),
        services: current.services.filter((sv) => !scootyIds.has(sv.scooty_id)),
        loans: current.loans.filter((l) => l.customer_id !== id),
        reminders: current.reminders.filter((r) => r.customer_id !== id),
      };
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.from("customers").delete().eq("id", id);
        if (error) throw error;
      }
      notify({ title: "Customer deleted" });
    },
    [notify, persistLocalDb, supabaseMode]
  );

  const updateScootyKm = useCallback(
    async (scootyId: string, lastKm: number) => {
      const current = dbRef.current;
      const today = todayISO();
      const update = applyOdometer(current, scootyId, lastKm, today);
      if (!update) return;
      const { db: nextDb, result } = runDailyMaintenance(update.db, today);

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase
          .from("scooties")
          .update({ last_km: lastKm, km_updated_at: today })
          .eq("id", scootyId);
        if (error) throw error;
        for (const svc of update.dueNow) {
          await supabase
            .from("services")
            .update({ due_date: svc.due_date, km_triggered: true })
            .eq("id", svc.id);
        }
        await supabase.from("activity_log").insert(update.entries);
        await pushMaintenanceToSupabase(result);
      }
      if (update.dueNow.length > 0) {
        notify({
          title: `Free service ${update.dueNow.map((s) => s.number).join(", ")} is due now`,
          description: `${lastKm.toLocaleString("en-IN")} km reached before the month date.`,
          variant: "success",
        });
      } else {
        notify({ title: "Odometer updated", variant: "success" });
      }
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, supabaseMode]
  );

  const completeService = useCallback(
    async (
      serviceId: string,
      opts: { doneDate: string; kmAtService: number; markPaid?: boolean }
    ) => {
      const current = dbRef.current;
      const service = current.services.find((s) => s.id === serviceId);
      if (!service) return;
      const scooty = current.scooties.find((s) => s.id === service.scooty_id);

      const computed = computeServiceState(service, opts.doneDate);
      const isVoidOrPaid = opts.markPaid || computed.effectiveStatus === "void";
      const nextStatus: "done" | "paid" = isVoidOrPaid ? "paid" : "done";
      const charge = isVoidOrPaid ? 100 : 0;

      const updatedService: ServiceRecord = {
        ...service,
        status: nextStatus,
        done_date: opts.doneDate,
        km_at_service: opts.kmAtService,
        charge,
      };

      const candidate: RideCareDatabase = {
        ...current,
        services: current.services.map((s) => (s.id === serviceId ? updatedService : s)),
        scooties: scooty
          ? current.scooties.map((sc) =>
              sc.id === scooty.id && opts.kmAtService > sc.last_km
                ? { ...sc, last_km: opts.kmAtService, km_updated_at: opts.doneDate }
                : sc
            )
          : current.scooties,
      };
      const { db: nextDb, result } = runDailyMaintenance(candidate, todayISO());

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase
          .from("services")
          .update({
            status: nextStatus,
            done_date: opts.doneDate,
            km_at_service: opts.kmAtService,
            charge,
          })
          .eq("id", serviceId);
        if (error) throw error;

        if (scooty && opts.kmAtService > scooty.last_km) {
          await supabase
            .from("scooties")
            .update({ last_km: opts.kmAtService, km_updated_at: opts.doneDate })
            .eq("id", scooty.id);
        }
        await pushMaintenanceToSupabase(result);
      }

      notify({
        title: `Service #${service.number} marked ${nextStatus === "paid" ? "paid (₹100)" : "done"}`,
        description: "Feedback and Google review messages are scheduled.",
        variant: "success",
      });
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, supabaseMode]
  );

  const addLoan = useCallback(
    async (input: NewLoanInput & { customer_id: string; scooty_id: string | null }) => {
      const current = dbRef.current;
      const loan = buildLoan(
        {
          id: generateUuid(),
          customer_id: input.customer_id,
          scooty_id: input.scooty_id,
          created_at: new Date().toISOString(),
        },
        input
      );

      const loanEntry = makeActivity({
        customer_id: loan.customer_id,
        scooty_id: loan.scooty_id,
        kind: "loan_added",
        title: `${loan.company} loan added`,
        detail: `${formatRupees(loan.emi_amount)} a month for ${loan.tenure_months} months, ${loan.emis_paid} paid already`,
      });
      const candidate: RideCareDatabase = {
        ...current,
        loans: [loan, ...current.loans],
        activity: [loanEntry, ...current.activity],
      };
      const { db: nextDb, result } = runDailyMaintenance(candidate, todayISO());

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.from("loans").insert(loan);
        if (error) throw error;
        await supabase.from("activity_log").insert(loanEntry);
        await pushMaintenanceToSupabase(result);
      }
      notify({
        title: "Loan added",
        description: `${loan.company} · ${formatRupees(loan.emi_amount)} · ${loanProgressLabel(loan)}. EMI reminders scheduled.`,
        variant: "success",
      });
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, supabaseMode]
  );

  const advanceLoanEmi = useCallback(
    async (loanId: string) => {
      const current = dbRef.current;
      const loan = current.loans.find((l) => l.id === loanId);
      if (!loan || loan.status !== "active") return;

      const advanced = advanceLoanOneCycle(loan);
      const paidEntry = makeActivity({
        customer_id: loan.customer_id,
        scooty_id: loan.scooty_id,
        kind: advanced.status === "closed" ? "loan_closed" : "emi_paid",
        title:
          advanced.status === "closed"
            ? `Loan closed: all ${loan.tenure_months} EMIs paid`
            : `EMI ${advanced.emis_paid} of ${loan.tenure_months} marked paid`,
        detail: `${loan.company} · ${formatRupees(loan.emi_amount)}`,
      });
      const candidate: RideCareDatabase = {
        ...current,
        loans: current.loans.map((l) => (l.id === loanId ? advanced : l)),
        activity: [paidEntry, ...current.activity],
      };
      const { db: nextDb, result } = runDailyMaintenance(candidate, todayISO());

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase
          .from("loans")
          .update({
            next_emi_date: advanced.next_emi_date,
            emis_paid: advanced.emis_paid,
            status: advanced.status,
          })
          .eq("id", loanId);
        if (error) throw error;
        await supabase.from("activity_log").insert(paidEntry);
        await pushMaintenanceToSupabase(result);
      }
      notify(
        advanced.status === "closed"
          ? {
              title: "Loan fully paid",
              description: `All ${advanced.tenure_months} EMIs are paid. EMI reminders have stopped.`,
              variant: "success",
            }
          : {
              title: "EMI marked paid",
              description: `${loanProgressLabel(advanced)} is next, on ${formatDisplayDate(advanced.next_emi_date)}.`,
              variant: "success",
            }
      );
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, supabaseMode]
  );

  const closeLoan = useCallback(
    async (loanId: string) => {
      const current = dbRef.current;
      const target = current.loans.find((l) => l.id === loanId);
      if (!target) return;
      const closedEntry = makeActivity({
        customer_id: target.customer_id,
        scooty_id: target.scooty_id,
        kind: "loan_closed",
        title: `${target.company} loan closed manually`,
        detail: `${target.emis_paid} of ${target.tenure_months} EMIs were paid`,
      });
      const candidate: RideCareDatabase = {
        ...current,
        loans: current.loans.map((l) => (l.id === loanId ? { ...l, status: "closed" } : l)),
        activity: [closedEntry, ...current.activity],
      };
      const { db: nextDb, result } = runDailyMaintenance(candidate, todayISO());
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase
          .from("loans")
          .update({ status: "closed" })
          .eq("id", loanId);
        if (error) throw error;
        await supabase.from("activity_log").insert(closedEntry);
        await pushMaintenanceToSupabase(result);
      }
      notify({ title: "Loan marked closed" });
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, supabaseMode]
  );

  const updateReminderText = useCallback(
    async (id: string, messageText: string) => {
      const current = dbRef.current;
      const nextDb: RideCareDatabase = {
        ...current,
        reminders: current.reminders.map((r) =>
          r.id === id ? { ...r, message_text: messageText } : r
        ),
      };
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase
          .from("reminders")
          .update({ message_text: messageText })
          .eq("id", id);
        if (error) throw error;
      }
      notify({ title: "Message text saved", variant: "success" });
    },
    [notify, persistLocalDb, supabaseMode]
  );

  const markRemindersStatus = useCallback(
    async (ids: string[], status: ReminderStatus, channel: ReminderChannel = null) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const current = dbRef.current;
      const sentAt = status === "sent" ? new Date().toISOString() : null;
      const patch =
        status === "pending"
          ? { status, channel, sent_at: sentAt, opened_at: null, opened_channel: null }
          : { status, channel, sent_at: sentAt };
      const nextDb: RideCareDatabase = {
        ...current,
        reminders: current.reminders.map((r) => (idSet.has(r.id) ? { ...r, ...patch } : r)),
      };
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.from("reminders").update(patch).in("id", ids);
        if (error) throw error;
      }
      const many = ids.length > 1 ? ` (${ids.length})` : "";
      notify({
        title:
          status === "sent"
            ? `Marked sent${many}${channel ? ` via ${channel}` : ""}`
            : status === "skipped"
            ? `Reminder skipped${many}`
            : "Moved back to pending",
        variant: status === "sent" ? "success" : "default",
      });
    },
    [notify, persistLocalDb, supabaseMode]
  );

  const markReminderStatus = useCallback(
    (id: string, status: ReminderStatus, channel: ReminderChannel = null) =>
      markRemindersStatus([id], status, channel),
    [markRemindersStatus]
  );

  const markRemindersOpened = useCallback(
    async (ids: string[], channel: "whatsapp" | "sms") => {
      const idSet = new Set(ids);
      const openedAt = new Date().toISOString();
      const current = dbRef.current;
      const nextDb: RideCareDatabase = {
        ...current,
        reminders: current.reminders.map((r) =>
          idSet.has(r.id) && r.status === "pending"
            ? { ...r, opened_at: openedAt, opened_channel: channel }
            : r
        ),
      };
      // The link opens immediately; saving happens behind it and never blocks the tap.
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase
          .from("reminders")
          .update({ opened_at: openedAt, opened_channel: channel })
          .in("id", ids);
        if (error) throw error;
      }
    },
    [persistLocalDb, supabaseMode]
  );

  const sendReminderEmail = useCallback(
    async (id: string) => {
      const current = dbRef.current;
      const rem = current.reminders.find((r) => r.id === id);
      if (!rem) return;

      const res = await fetch("/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reminderId: id,
          messageText: rem.message_text,
        }),
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        simulated?: boolean;
        error?: string;
      };

      if (!res.ok) {
        notify({
          title: "Email failed",
          description: payload.error || "Could not send email.",
          variant: "error",
        });
        return;
      }

      const nowIso = new Date().toISOString();
      setDb((prev) => ({
        ...prev,
        reminders: prev.reminders.map((r) =>
          r.id === id ? { ...r, status: "sent", channel: "email", sent_at: nowIso } : r
        ),
      }));

      notify({
        title: payload.simulated ? "Email marked sent (Demo Mode)" : "Email sent via Gmail",
        description: payload.simulated
          ? "Set GMAIL_USER and GMAIL_APP_PASSWORD in .env.local to deliver real emails."
          : "Customer notified in English & Bengali.",
        variant: "success",
      });
    },
    [notify]
  );

  const createQuickReminder = useCallback(
    async (customerId: string, type: ReminderType, scootyId?: string) => {
      const current = dbRef.current;
      const customer = current.customers.find((c) => c.id === customerId);
      if (!customer) throw new Error("Customer not found");
      const scooty = scootyId
        ? current.scooties.find((s) => s.id === scootyId)
        : current.scooties.find((s) => s.customer_id === customerId);

      const reminder: Reminder = {
        id: generateUuid(),
        customer_id: customerId,
        type,
        ref_id: null, // Manual quick reminder; don't collide with cron dedupe index
        due_date: today,
        status: "pending",
        channel: null,
        sent_at: null,
        message_text: renderBilingualMessage(current.templates, type, {
          customer_name: customer.name,
          model: scooty?.model || "Scooty",
          reg_no: scooty?.reg_no || "",
          settings: current.settings,
        }),
        created_at: new Date().toISOString(),
      };

      const nextDb: RideCareDatabase = {
        ...current,
        reminders: [reminder, ...current.reminders],
      };

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.from("reminders").insert(reminder);
        if (error) throw error;
      }

      notify({
        title: "Message created",
        description: "Ready to send in Messages.",
        variant: "success",
      });
      return reminder;
    },
    [notify, persistLocalDb, supabaseMode, today]
  );

  const updateSettings = useCallback(
    async (
      patch: Partial<
        Pick<
          AppSettings,
          | "owner_name"
          | "business_name"
          | "owner_phone"
          | "sender_email"
          | "google_review_link"
          | "booking_link"
        >
      >
    ) => {
      const current = dbRef.current;
      const updatedSettings: AppSettings = {
        ...current.settings,
        ...patch,
        updated_at: new Date().toISOString(),
      };
      const nextDb: RideCareDatabase = {
        ...current,
        settings: updatedSettings,
      };
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.from("settings").upsert(updatedSettings);
        if (error) throw error;
      }
      notify({ title: "Settings saved", variant: "success" });
    },
    [notify, persistLocalDb, supabaseMode]
  );

  const updateTemplate = useCallback(
    async (type: ReminderType, textEn: string, textBn: string) => {
      const current = dbRef.current;
      const nowIso = new Date().toISOString();
      const nextTemplates = current.templates.map((t) =>
        t.type === type ? { ...t, text_en: textEn, text_bn: textBn, updated_at: nowIso } : t
      );
      const nextDb: RideCareDatabase = {
        ...current,
        templates: nextTemplates,
      };
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const found = nextTemplates.find((t) => t.type === type);
        if (found) {
          const { error } = await supabase.from("templates").upsert(found);
          if (error) throw error;
        }
      }
      notify({ title: "Template updated", variant: "success" });
    },
    [notify, persistLocalDb, supabaseMode]
  );

  const runDailyCron = useCallback(async (): Promise<CronRunResponse | null> => {
    setSyncing(true);
    try {
      const res = await fetch("/api/cron/daily", { method: "POST" });
      const data = (await res.json()) as CronRunResponse & { error?: string };
      if (!res.ok) {
        notify({
          title: "Daily check failed",
          description: data.error || "Unable to run cron check.",
          variant: "error",
        });
        return null;
      }
      await fetchDatabase(true);
      notify({
        title: "Daily check complete",
        description: `Generated ${data.generatedRemindersCount} reminders · Voided ${data.voidedServicesCount} services · Sent ${data.emailsSent} emails.`,
        variant: "success",
      });
      return data;
    } finally {
      setSyncing(false);
    }
  }, [fetchDatabase, notify]);

  const resetDemoData = useCallback(async () => {
    if (supabaseMode) return;
    setSyncing(true);
    try {
      const res = await fetch("/api/local-db", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      if (res.ok) {
        const fresh = (await res.json()) as RideCareDatabase;
        setDb(fresh);
        notify({ title: "Demo data reset", variant: "success" });
      }
    } finally {
      setSyncing(false);
    }
  }, [notify, supabaseMode]);

  const value: RideCareContextValue = {
    db,
    loading,
    syncing,
    mode,
    today,
    toasts,
    dismissToast,
    notify,
    refresh: () => fetchDatabase(true),
    addDelivery,
    runAutoCheck,
    updateCustomer,
    deleteCustomer,
    updateScootyKm,
    completeService,
    addLoan,
    advanceLoanEmi,
    closeLoan,
    updateReminderText,
    markReminderStatus,
    markRemindersStatus,
    markRemindersOpened,
    sendReminderEmail,
    createQuickReminder,
    updateSettings,
    updateTemplate,
    runDailyCron,
    resetDemoData,
    addDeliveryOpen,
    setAddDeliveryOpen,
    openAddDelivery,
  };

  return <RideCareContext.Provider value={value}>{children}</RideCareContext.Provider>;
}

export function useRideCare() {
  const ctx = useContext(RideCareContext);
  if (!ctx) {
    throw new Error("useRideCare must be used inside RideCareProvider");
  }
  return ctx;
}
