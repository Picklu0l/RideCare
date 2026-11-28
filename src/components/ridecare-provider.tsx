"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import {
  computeServiceState,
  generateDeliveryReminders,
  generateLoanReminders,
  generateScootyServices,
  generateServiceCompletedReminders,
} from "@/lib/schedule";
import { DEFAULT_TEMPLATES, renderBilingualMessage } from "@/lib/templates";
import {
  addMonthsSafe,
  generateUuid,
  nextMonthlyDateForDay,
  todayISO,
} from "@/lib/utils";
import type {
  AddDeliveryInput,
  AppSettings,
  Customer,
  Loan,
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
  addCustomer: (input: {
    name: string;
    phone: string;
    email?: string;
    address?: string;
    notes?: string;
  }) => Promise<Customer>;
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
  addLoan: (input: {
    customer_id: string;
    scooty_id: string | null;
    company: string;
    loan_ref_id: string;
    emi_day: number;
    next_emi_date: string;
  }) => Promise<void>;
  advanceLoanEmi: (loanId: string) => Promise<void>;
  closeLoan: (loanId: string) => Promise<void>;
  updateReminderText: (id: string, messageText: string) => Promise<void>;
  markReminderStatus: (
    id: string,
    status: ReminderStatus,
    channel?: ReminderChannel
  ) => Promise<void>;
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
  preselectedCustomerId: string | undefined;
  openAddDeliveryForCustomer: (customerId?: string) => void;
}

const EMPTY_DB: RideCareDatabase = {
  customers: [],
  scooties: [],
  services: [],
  loans: [],
  reminders: [],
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
  const [preselectedCustomerId, setPreselectedCustomerId] = useState<string | undefined>(
    undefined
  );

  const dbRef = useRef(db);
  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const today = useMemo(() => todayISO(), []);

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
          { data: templates },
          { data: settingsRows },
        ] = await Promise.all([
          supabase.from("customers").select("*").order("created_at", { ascending: false }),
          supabase.from("scooties").select("*").order("delivery_date", { ascending: false }),
          supabase.from("services").select("*").order("due_date", { ascending: true }),
          supabase.from("loans").select("*").order("next_emi_date", { ascending: true }),
          supabase.from("reminders").select("*").order("due_date", { ascending: false }),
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

  // Initial load + focus refetch + realtime subscription / broadcast channel
  useEffect(() => {
    void Promise.resolve().then(() => fetchDatabase(false));

    const onFocus = () => {
      fetchDatabase(true);
    };
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        fetchDatabase(true);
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
  }, [fetchDatabase, supabaseMode]);

  const openAddDeliveryForCustomer = useCallback((customerId?: string) => {
    setPreselectedCustomerId(customerId);
    setAddDeliveryOpen(true);
  }, []);

  const addDelivery = useCallback(
    async (input: AddDeliveryInput) => {
      const current = dbRef.current;
      const nowIso = new Date().toISOString();

      let customer: Customer;
      let isNewCustomer = false;

      if (input.mode === "existing" && input.existingCustomerId) {
        const found = current.customers.find((c) => c.id === input.existingCustomerId);
        if (!found) throw new Error("Selected customer not found.");
        customer = found;
      } else {
        isNewCustomer = true;
        customer = {
          id: generateUuid(),
          name: (input.name || "").trim(),
          phone: (input.phone || "").trim(),
          email: input.email?.trim() || null,
          address: input.address?.trim() || null,
          notes: input.customerNotes?.trim() || "",
          created_at: nowIso,
        };
      }

      const scooty: Scooty = {
        id: generateUuid(),
        customer_id: customer.id,
        model: input.model.trim(),
        reg_no: input.reg_no.trim().toUpperCase(),
        chassis_no: input.chassis_no.trim().toUpperCase(),
        delivery_date: input.delivery_date,
        last_km: Number(input.last_km) || 0,
        notes: input.scootyNotes?.trim() || "",
        created_at: nowIso,
      };

      const newServices = generateScootyServices(scooty.id, scooty.delivery_date);

      let newLoan: Loan | null = null;
      if (input.hasLoan && input.loanCompany?.trim()) {
        const emiDay = Math.min(31, Math.max(1, Number(input.emiDay) || 5));
        const nextEmi =
          input.nextEmiDate || nextMonthlyDateForDay(scooty.delivery_date, emiDay);
        newLoan = {
          id: generateUuid(),
          customer_id: customer.id,
          scooty_id: scooty.id,
          company: input.loanCompany.trim(),
          loan_ref_id: input.loanRefId?.trim() || "",
          emi_day: emiDay,
          next_emi_date: nextEmi,
          status: "active",
          created_at: nowIso,
        };
      }

      const newReminders = generateDeliveryReminders({
        customer,
        scooty,
        services: newServices,
        loan: newLoan,
        templates: current.templates,
        settings: current.settings,
      });

      const optimisticDb: RideCareDatabase = {
        ...current,
        customers: isNewCustomer ? [customer, ...current.customers] : current.customers,
        scooties: [scooty, ...current.scooties],
        services: [...current.services, ...newServices],
        loans: newLoan ? [newLoan, ...current.loans] : current.loans,
        reminders: [...newReminders, ...current.reminders],
      };

      if (!supabaseMode) {
        await persistLocalDb(optimisticDb);
      } else {
        setDb(optimisticDb);
        const supabase = createSupabaseBrowserClient();
        if (isNewCustomer) {
          const { error } = await supabase.from("customers").insert(customer);
          if (error) throw error;
        }
        const { error: scErr } = await supabase.from("scooties").insert(scooty);
        if (scErr) throw scErr;
        const { error: svErr } = await supabase.from("services").insert(newServices);
        if (svErr) throw svErr;
        if (newLoan) {
          const { error: lnErr } = await supabase.from("loans").insert(newLoan);
          if (lnErr) throw lnErr;
        }
        if (newReminders.length > 0) {
          const { error: rmErr } = await supabase.from("reminders").insert(newReminders);
          if (rmErr) throw rmErr;
        }
      }

      notify({
        title: "Delivery added",
        description: `${scooty.model} for ${customer.name} · 3 services & ${newReminders.length} reminders scheduled.`,
        variant: "success",
      });

      return { customerId: customer.id, scootyId: scooty.id };
    },
    [notify, persistLocalDb, supabaseMode]
  );

  const addCustomer = useCallback(
    async (input: {
      name: string;
      phone: string;
      email?: string;
      address?: string;
      notes?: string;
    }) => {
      const current = dbRef.current;
      const customer: Customer = {
        id: generateUuid(),
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() || null,
        address: input.address?.trim() || null,
        notes: input.notes?.trim() || "",
        created_at: new Date().toISOString(),
      };
      const nextDb: RideCareDatabase = {
        ...current,
        customers: [customer, ...current.customers],
      };

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.from("customers").insert(customer);
        if (error) throw error;
      }

      notify({
        title: "Customer added",
        description: customer.name,
        variant: "success",
      });
      return customer;
    },
    [notify, persistLocalDb, supabaseMode]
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
      const nextDb: RideCareDatabase = {
        ...current,
        scooties: current.scooties.map((s) =>
          s.id === scootyId ? { ...s, last_km: lastKm } : s
        ),
      };
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase
          .from("scooties")
          .update({ last_km: lastKm })
          .eq("id", scootyId);
        if (error) throw error;
      }
      notify({ title: "Odometer updated", variant: "success" });
    },
    [notify, persistLocalDb, supabaseMode]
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
      const customer = scooty
        ? current.customers.find((c) => c.id === scooty.customer_id)
        : undefined;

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

      const followUpReminders =
        scooty && customer
          ? generateServiceCompletedReminders({
              customer,
              scooty,
              service: updatedService,
              doneDate: opts.doneDate,
              templates: current.templates,
              settings: current.settings,
            })
          : [];

      const nextDb: RideCareDatabase = {
        ...current,
        services: current.services.map((s) => (s.id === serviceId ? updatedService : s)),
        scooties: scooty
          ? current.scooties.map((sc) =>
              sc.id === scooty.id && opts.kmAtService > sc.last_km
                ? { ...sc, last_km: opts.kmAtService }
                : sc
            )
          : current.scooties,
        reminders: [...followUpReminders, ...current.reminders],
      };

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
            .update({ last_km: opts.kmAtService })
            .eq("id", scooty.id);
        }
        if (followUpReminders.length > 0) {
          await supabase.from("reminders").upsert(followUpReminders, {
            onConflict: "type,ref_id,due_date",
            ignoreDuplicates: true,
          });
        }
      }

      notify({
        title: `Service #${service.number} marked ${nextStatus === "paid" ? "Paid (₹100)" : "Done"}`,
        description: "Feedback & Google review reminders scheduled.",
        variant: "success",
      });
    },
    [notify, persistLocalDb, supabaseMode]
  );

  const addLoan = useCallback(
    async (input: {
      customer_id: string;
      scooty_id: string | null;
      company: string;
      loan_ref_id: string;
      emi_day: number;
      next_emi_date: string;
    }) => {
      const current = dbRef.current;
      const customer = current.customers.find((c) => c.id === input.customer_id);
      if (!customer) return;
      const scooty = input.scooty_id
        ? current.scooties.find((s) => s.id === input.scooty_id)
        : undefined;

      const loan: Loan = {
        id: generateUuid(),
        customer_id: input.customer_id,
        scooty_id: input.scooty_id,
        company: input.company.trim(),
        loan_ref_id: input.loan_ref_id.trim(),
        emi_day: input.emi_day,
        next_emi_date: input.next_emi_date,
        status: "active",
        created_at: new Date().toISOString(),
      };

      const loanReminders = generateLoanReminders({
        customer,
        scooty,
        loan,
        templates: current.templates,
        settings: current.settings,
      });

      const nextDb: RideCareDatabase = {
        ...current,
        loans: [loan, ...current.loans],
        reminders: [...loanReminders, ...current.reminders],
      };

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase.from("loans").insert(loan);
        if (error) throw error;
        await supabase.from("reminders").insert(loanReminders);
      }
      notify({ title: "Loan added", description: `${loan.company} EMI reminders active.`, variant: "success" });
    },
    [notify, persistLocalDb, supabaseMode]
  );

  const advanceLoanEmi = useCallback(
    async (loanId: string) => {
      const current = dbRef.current;
      const loan = current.loans.find((l) => l.id === loanId);
      if (!loan) return;
      const customer = current.customers.find((c) => c.id === loan.customer_id);
      const scooty = loan.scooty_id
        ? current.scooties.find((s) => s.id === loan.scooty_id)
        : undefined;

      const nextEmiDate = addMonthsSafe(loan.next_emi_date, 1);
      const updatedLoan: Loan = { ...loan, next_emi_date: nextEmiDate };
      const newReminders = customer
        ? generateLoanReminders({
            customer,
            scooty,
            loan: updatedLoan,
            templates: current.templates,
            settings: current.settings,
          })
        : [];

      const nextDb: RideCareDatabase = {
        ...current,
        loans: current.loans.map((l) => (l.id === loanId ? updatedLoan : l)),
        reminders: [...newReminders, ...current.reminders],
      };

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase
          .from("loans")
          .update({ next_emi_date: nextEmiDate })
          .eq("id", loanId);
        if (error) throw error;
        if (newReminders.length > 0) {
          await supabase.from("reminders").upsert(newReminders, {
            onConflict: "type,ref_id,due_date",
            ignoreDuplicates: true,
          });
        }
      }
      notify({ title: "EMI advanced to next month", variant: "success" });
    },
    [notify, persistLocalDb, supabaseMode]
  );

  const closeLoan = useCallback(
    async (loanId: string) => {
      const current = dbRef.current;
      const nextDb: RideCareDatabase = {
        ...current,
        loans: current.loans.map((l) => (l.id === loanId ? { ...l, status: "closed" } : l)),
      };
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
      }
      notify({ title: "Loan marked closed" });
    },
    [notify, persistLocalDb, supabaseMode]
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

  const markReminderStatus = useCallback(
    async (id: string, status: ReminderStatus, channel: ReminderChannel = null) => {
      const current = dbRef.current;
      const sentAt = status === "sent" ? new Date().toISOString() : null;
      const nextDb: RideCareDatabase = {
        ...current,
        reminders: current.reminders.map((r) =>
          r.id === id ? { ...r, status, channel, sent_at: sentAt } : r
        ),
      };
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        setDb(nextDb);
        const supabase = createSupabaseBrowserClient();
        const { error } = await supabase
          .from("reminders")
          .update({ status, channel, sent_at: sentAt })
          .eq("id", id);
        if (error) throw error;
      }
      notify({
        title:
          status === "sent"
            ? `Marked sent${channel ? ` via ${channel}` : ""}`
            : status === "skipped"
            ? "Reminder skipped"
            : "Moved back to pending",
        variant: status === "sent" ? "success" : "default",
      });
    },
    [notify, persistLocalDb, supabaseMode]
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
    addCustomer,
    updateCustomer,
    deleteCustomer,
    updateScootyKm,
    completeService,
    addLoan,
    advanceLoanEmi,
    closeLoan,
    updateReminderText,
    markReminderStatus,
    sendReminderEmail,
    createQuickReminder,
    updateSettings,
    updateTemplate,
    runDailyCron,
    resetDemoData,
    addDeliveryOpen,
    setAddDeliveryOpen,
    preselectedCustomerId,
    openAddDeliveryForCustomer,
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
