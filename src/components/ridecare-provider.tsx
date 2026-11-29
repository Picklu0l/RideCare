"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { fetchAllPages } from "@/lib/supabase/paginate";
import {
  clearOfflineSnapshot,
  readOfflineSnapshot,
  writeOfflineSnapshot,
} from "@/lib/offline-cache";
import {
  computeServiceState,
  generateScootyServices,
  getGraceEndDate,
  refreshPendingReminderMessages,
  runDailyMaintenance,
  type MaintenanceResult,
} from "@/lib/schedule";
import { DEFAULT_TEMPLATES, joinBilingualMessage, mergeDefaultTemplates } from "@/lib/templates";
import { applyOdometer } from "@/lib/activity";
import { latestChannel, withChannelUsed } from "@/lib/reminder-channels";
import { makeActivity } from "@/lib/activity-entry";
import {
  advanceLoanOneCycle,
  applyLoanEdits,
  buildLoan,
  formatRupees,
  loanProgressLabel,
} from "@/lib/loan";
import {
  addMonthsSafe,
  deterministicUuid,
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

function subscribeOnlineStatus(callback: () => void) {
  window.addEventListener("online", callback);
  window.addEventListener("offline", callback);
  return () => {
    window.removeEventListener("online", callback);
    window.removeEventListener("offline", callback);
  };
}

function getOfflineSnapshot() {
  return typeof navigator !== "undefined" ? !navigator.onLine : false;
}

function getServerOfflineSnapshot() {
  return false;
}

export function clearOfflineCache() {
  void clearOfflineSnapshot();
}

function readOfflineCache() {
  return readOfflineSnapshot();
}

function writeOfflineCache(db: RideCareDatabase): Promise<string> {
  return writeOfflineSnapshot(db);
}

export interface ScheduleFestivalInput {
  festivalName: string;
  dueDate: string;
  textEn: string;
  textBn: string;
  audience: "all" | "active_loan" | "recent_90d";
}

interface RideCareContextValue {
  db: RideCareDatabase;
  loading: boolean;
  mode: "supabase" | "demo";
  today: string;
  isOffline: boolean;
  usingCachedData: boolean;
  lastSyncedAt: string | null;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (toast: Omit<ToastMessage, "id">) => void;
  addDelivery: (input: AddDeliveryInput) => Promise<{ customerId: string; scootyId: string }>;
  runAutoCheck: () => Promise<boolean>;
  loadCustomerActivity: (customerId: string) => Promise<void>;
  loadAllActivity: () => Promise<ActivityEntry[]>;
  updateCustomer: (
    id: string,
    patch: Partial<Pick<Customer, "name" | "phone" | "email" | "address" | "notes" | "dob">>
  ) => Promise<void>;
  updateScooty: (
    scootyId: string,
    patch: Partial<Pick<Scooty, "model" | "delivery_date">>
  ) => Promise<void>;
  deleteCustomer: (id: string) => Promise<void>;
  updateScootyKm: (scootyId: string, lastKm: number) => Promise<void>;
  completeService: (
    serviceId: string,
    opts: { doneDate: string; kmAtService: number; markPaid?: boolean }
  ) => Promise<void>;
  undoService: (serviceId: string) => Promise<void>;
  addLoan: (input: NewLoanInput & { customer_id: string; scooty_id: string }) => Promise<void>;
  updateLoan: (
    loanId: string,
    patch: Partial<Pick<Loan, "company" | "emi_amount" | "tenure_months" | "emis_paid" | "next_emi_date">>
  ) => Promise<void>;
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
  sendCombinedReminderEmail: (ids: string[], messageText: string) => Promise<void>;
  scheduleFestivalWish: (input: ScheduleFestivalInput) => Promise<number>;
  updateSettings: (
    patch: Partial<
      Pick<
        AppSettings,
        | "owner_name"
        | "business_name"
        | "sender_email"
        | "google_review_link"
        | "booking_link"
        | "daily_email_fallback"
      >
    >
  ) => Promise<void>;
  updateTemplate: (type: ReminderType, textEn: string, textBn: string) => Promise<void>;
  refreshPendingMessages: () => Promise<number>;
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
  const isOffline = useSyncExternalStore(
    subscribeOnlineStatus,
    getOfflineSnapshot,
    getServerOfflineSnapshot
  );
  const [usingCachedData, setUsingCachedData] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [addDeliveryOpen, setAddDeliveryOpen] = useState(false);

  const dbRef = useRef(db);
  useEffect(() => {
    dbRef.current = db;
  }, [db]);

  const [today, setToday] = useState(() => todayISO());
  const lastCheckRef = useRef<string>("");
  const lastAutoCheckAtRef = useRef<number>(0);
  const lastFetchAtRef = useRef<number>(0);
  const fetchSeqRef = useRef(0);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((toast: Omit<ToastMessage, "id">) => {
    const id = generateUuid();
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4200);
  }, []);

  const fetchDatabase = useCallback(async () => {
    const seq = ++fetchSeqRef.current;
    try {
      if (!supabaseMode) {
        const res = await fetch("/api/local-db", { cache: "no-store" });
        if (!res.ok) throw new Error("Could not load local data");
        const data = (await res.json()) as RideCareDatabase;
        if (seq !== fetchSeqRef.current) return;
        setDb(data);
        setUsingCachedData(false);
        setLastSyncedAt(new Date().toISOString());
        return;
      }

      if (typeof navigator !== "undefined" && !navigator.onLine) {
        const cached = await readOfflineCache();
        if (cached && seq === fetchSeqRef.current) {
          setDb(cached.db);
          setUsingCachedData(true);
          setLastSyncedAt(cached.savedAt);
        }
        return;
      }

      const supabase = createSupabaseBrowserClient();
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) {
        const isOnline = typeof navigator === "undefined" || navigator.onLine !== false;
        if (isOnline) {
          clearOfflineCache();
          setLoading(false);
          if (typeof window !== "undefined" && window.location.pathname !== "/login") {
            window.location.replace("/login");
          }
        }
        return;
      }

      const [
        { data: customers, error: custErr },
        { data: scooties, error: scErr },
        { data: services, error: svErr },
        { data: loans, error: lnErr },
        { data: reminders, error: remErr },
        { data: templates, error: tplErr },
        { data: settingsRows, error: setErr },
      ] = await Promise.all([
        fetchAllPages<Customer>((from, to) =>
          supabase
            .from("customers")
            .select("*")
            .order("created_at", { ascending: false })
            .order("id", { ascending: true })
            .range(from, to)
        ),
        fetchAllPages<Scooty>((from, to) =>
          supabase
            .from("scooties")
            .select("*")
            .order("delivery_date", { ascending: false })
            .order("id", { ascending: true })
            .range(from, to)
        ),
        fetchAllPages<ServiceRecord>((from, to) =>
          supabase
            .from("services")
            .select("*")
            .order("due_date", { ascending: true })
            .order("id", { ascending: true })
            .range(from, to)
        ),
        fetchAllPages<Loan>((from, to) =>
          supabase
            .from("loans")
            .select("*")
            .order("next_emi_date", { ascending: true })
            .order("id", { ascending: true })
            .range(from, to)
        ),
        fetchAllPages<Reminder>((from, to) =>
          supabase
            .from("reminders")
            .select("*")
            .order("due_date", { ascending: false })
            .order("id", { ascending: true })
            .range(from, to)
        ),
        supabase.from("templates").select("*"),
        supabase.from("settings").select("*").limit(1),
      ]);

      const anyErr = custErr || scErr || svErr || lnErr || remErr || tplErr || setErr;
      if (anyErr) throw anyErr;
      if (seq !== fetchSeqRef.current) return;

      const nowIso = new Date().toISOString();
      const loaded: RideCareDatabase = {
        customers: (customers || []) as Customer[],
        scooties: (scooties || []) as Scooty[],
        services: (services || []) as ServiceRecord[],
        loans: (loans || []) as Loan[],
        reminders: (reminders || []) as Reminder[],
        activity: dbRef.current.activity,
        templates:
          templates && templates.length > 0
            ? mergeDefaultTemplates(templates as MessageTemplate[], nowIso)
            : DEFAULT_TEMPLATES.map((t) => ({ ...t, updated_at: nowIso })),
        settings: (settingsRows?.[0] as AppSettings) || EMPTY_DB.settings,
      };
      setDb(loaded);
      setUsingCachedData(false);
      lastFetchAtRef.current = Date.now();
      setLastSyncedAt(await writeOfflineCache(loaded));
    } catch (err) {
      console.error("RideCare sync error:", err);
      if (supabaseMode) {
        const cached = await readOfflineCache();
        if (cached && dbRef.current.customers.length === 0) {
          setDb(cached.db);
          setUsingCachedData(true);
          setLastSyncedAt(cached.savedAt);
        }
      }
    } finally {
      lastFetchAtRef.current = Date.now();
      setLoading(false);
    }
  }, [supabaseMode]);

  const loadAllActivity = useCallback(async (): Promise<ActivityEntry[]> => {
    if (!supabaseMode) return dbRef.current.activity;
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await fetchAllPages<ActivityEntry>((from, to) =>
      supabase
        .from("activity_log")
        .select("*")
        .order("occurred_at", { ascending: false })
        .order("id", { ascending: true })
        .range(from, to)
    );
    if (error) throw new Error(error.message);
    setDb((prev) => ({ ...prev, activity: data }));
    return data;
  }, [supabaseMode]);

  const loadCustomerActivity = useCallback(
    async (customerId: string) => {
      if (!supabaseMode) return;
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      try {
        const supabase = createSupabaseBrowserClient();
        const { data, error } = await supabase
          .from("activity_log")
          .select("*")
          .eq("customer_id", customerId)
          .order("occurred_at", { ascending: false });
        if (error || !data) return;
        setDb((prev) => {
          const other = prev.activity.filter((a) => a.customer_id !== customerId);
          const merged = [...(data as ActivityEntry[]), ...other].sort(
            (a, b) => Date.parse(b.occurred_at) - Date.parse(a.occurred_at)
          );
          return { ...prev, activity: merged };
        });
      } catch {
        // Best-effort full per-customer history hydration
      }
    },
    [supabaseMode]
  );

  const persistLocalDb = useCallback(async (nextDb: RideCareDatabase) => {
    const previous = dbRef.current;
    setDb(nextDb);
    try {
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
    } catch (err) {
      setDb(previous);
      throw err;
    }
  }, []);

  const broadcastDemoSync = useCallback(() => {
    if (supabaseMode || typeof BroadcastChannel === "undefined") return;
    const ch = new BroadcastChannel("ridecare-local-sync");
    ch.postMessage({ type: "updated", ts: Date.now() });
    ch.close();
  }, [supabaseMode]);

  const runAutoCheck = useCallback(async (): Promise<boolean> => {
    const date = todayISO();
    lastCheckRef.current = date;
    lastAutoCheckAtRef.current = Date.now();
    setToday(date);
    if (typeof navigator !== "undefined" && !navigator.onLine) return false;
    try {
      const res = await fetch("/api/cron/daily?scope=maintenance", { method: "POST" });
      if (!res.ok) return false;
      const body = (await res.json()) as {
        voidedServicesCount?: number;
        rolledLoansCount?: number;
        generatedRemindersCount?: number;
      };
      return (
        (body.voidedServicesCount ?? 0) > 0 ||
        (body.rolledLoansCount ?? 0) > 0 ||
        (body.generatedRemindersCount ?? 0) > 0
      );
    } catch {
      // Auto-check is best effort; the next load or the daily cron retries.
      return false;
    }
  }, []);

  // Load data first for immediate first paint, then run throttled maintenance when idle.
  const loadAndMaintain = useCallback(async () => {
    await fetchDatabase();
    const now = Date.now();
    const date = todayISO();
    const needsAutoCheck =
      lastCheckRef.current !== date || now - lastAutoCheckAtRef.current > 30 * 60 * 1000;
    if (!needsAutoCheck) return;

    const scheduleIdle =
      typeof window !== "undefined" && "requestIdleCallback" in window
        ? (cb: () => void) =>
            (window as unknown as { requestIdleCallback: (fn: () => void, opts?: { timeout: number }) => number }).requestIdleCallback(cb, { timeout: 1500 })
        : (cb: () => void) => window.setTimeout(cb, 700);

    scheduleIdle(() => {
      void runAutoCheck().then((changed) => {
        if (changed) void fetchDatabase();
      });
    });
  }, [fetchDatabase, runAutoCheck]);

  // Online listener + initial load + focus refetch + debounced realtime sync
  useEffect(() => {
    const handleOnline = () => {
      void loadAndMaintain();
    };
    window.addEventListener("online", handleOnline);

    void Promise.resolve().then(async () => {
      if (supabaseMode && dbRef.current.customers.length === 0) {
        const cached = await readOfflineCache();
        if (cached && dbRef.current.customers.length === 0) {
          setDb(cached.db);
          setLastSyncedAt(cached.savedAt);
          setLoading(false);
        }
      }
      await loadAndMaintain();
    });

    const syncOnReturn = async () => {
      if (lastCheckRef.current !== todayISO()) {
        await loadAndMaintain();
        return;
      }
      if (Date.now() - lastFetchAtRef.current < 15_000) return;
      await fetchDatabase();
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
    let realtimeTimer: ReturnType<typeof setTimeout> | null = null;

    if (supabaseMode) {
      const supabase = createSupabaseBrowserClient();
      const channel = supabase
        .channel("ridecare-realtime-all")
        .on("postgres_changes", { event: "*", schema: "public" }, () => {
          if (realtimeTimer) clearTimeout(realtimeTimer);
          realtimeTimer = setTimeout(() => {
            void fetchDatabase();
          }, 400);
        })
        .subscribe();
      cleanupRealtime = () => {
        if (realtimeTimer) clearTimeout(realtimeTimer);
        supabase.removeChannel(channel);
      };
    } else if (typeof BroadcastChannel !== "undefined") {
      const bc = new BroadcastChannel("ridecare-local-sync");
      bc.onmessage = () => {
        void fetchDatabase();
      };
      cleanupRealtime = () => bc.close();
    }

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
      cleanupRealtime();
    };
  }, [fetchDatabase, loadAndMaintain, supabaseMode]);

  const openAddDelivery = useCallback(() => {
    setAddDeliveryOpen(true);
  }, []);

  const pushMaintenanceToSupabase = useCallback(async (result: MaintenanceResult) => {
    const supabase = createSupabaseBrowserClient();
    if (result.voidedServiceIds.length > 0) {
      const { error } = await supabase
        .from("services")
        .update({ status: "void", charge: 100 })
        .in("id", result.voidedServiceIds);
      if (error) throw error;
    }
    for (const svc of result.pulledServices) {
      const { error } = await supabase
        .from("services")
        .update({ due_date: svc.due_date, km_triggered: svc.km_triggered })
        .eq("id", svc.id);
      if (error) throw error;
    }
    for (const loan of result.rolledLoans) {
      const { error } = await supabase
        .from("loans")
        .update({
          next_emi_date: loan.next_emi_date,
          emis_paid: loan.emis_paid,
          status: loan.status,
        })
        .eq("id", loan.id);
      if (error) throw error;
    }
    if (result.addedActivity.length > 0) {
      const { error } = await supabase
        .from("activity_log")
        .upsert(result.addedActivity, { onConflict: "id", ignoreDuplicates: true });
      if (error) throw error;
    }
    if (result.removedReminderIds.length > 0) {
      const { error } = await supabase
        .from("reminders")
        .delete()
        .in("id", result.removedReminderIds);
      if (error) throw error;
    }
    if (result.addedReminders.length > 0) {
      const { error } = await supabase
        .from("reminders")
        .upsert(result.addedReminders, {
          onConflict: "type,ref_id,due_date",
          ignoreDuplicates: true,
        });
      if (error) throw error;
    }
  }, []);

  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  const runSupabaseWrite = useCallback(
    (nextDb: RideCareDatabase, writeFn: () => Promise<void>) => {
      if (getOfflineSnapshot()) {
        const msg = "You're offline. Reconnect to save changes.";
        notify({ title: "Offline", description: msg, variant: "error" });
        return Promise.reject(new Error(msg));
      }
      const run = writeQueueRef.current.then(async () => {
        const previous = dbRef.current;
        setDb(nextDb);
        try {
          await writeFn();
          setLastSyncedAt(await writeOfflineCache(nextDb));
        } catch (err) {
          setDb(previous);
          const msg = err instanceof Error ? err.message : "Could not save changes. Please retry.";
          notify({ title: "Save failed", description: msg, variant: "error" });
          throw err;
        }
      });
      writeQueueRef.current = run.catch(() => undefined);
      return run;
    },
    [notify]
  );

  const addDelivery = useCallback(
    async (input: AddDeliveryInput) => {
      const current = dbRef.current;
      const nowIso = new Date().toISOString();

      const customer: Customer = {
        id: generateUuid(),
        name: input.name.trim(),
        phone: input.phone.trim(),
        email: input.email?.trim() || null,
        address: input.address?.trim() || null,
        notes: input.notes?.trim() || "",
        dob: input.dob?.trim() || null,
        created_at: nowIso,
      };

      const scooty: Scooty = {
        id: generateUuid(),
        customer_id: customer.id,
        model: input.model.trim(),
        delivery_date: input.delivery_date,
        last_km: 0,
        created_at: nowIso,
      };

      const newServices = generateScootyServices(scooty.id, scooty.delivery_date);

      let newLoan: Loan | null = null;
      if (input.hasLoan && input.loan) {
        newLoan = buildLoan(
          { id: generateUuid(), customer_id: customer.id, scooty_id: scooty.id, created_at: nowIso },
          input.loan,
          scooty.delivery_date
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
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const newServiceIds = new Set(newServices.map((s) => s.id));
          const finalServices = nextDb.services.filter((s) => newServiceIds.has(s.id));
          const finalLoan = newLoan ? nextDb.loans.find((l) => l.id === newLoan.id) ?? newLoan : null;
          const customerReminders = result.addedReminders.filter(
            (r) => r.customer_id === customer.id
          );
          const customerActivity = [
            ...(loanEntry ? [loanEntry] : []),
            ...result.addedActivity.filter((a) => a.customer_id === customer.id),
          ];

          const { error: rpcErr } = await supabase.rpc("create_delivery", {
            p_customer: customer,
            p_scooty: scooty,
            p_services: finalServices,
            p_loan: finalLoan,
            p_activity: customerActivity,
            p_reminders: customerReminders,
          });
          if (rpcErr) throw rpcErr;

          // Sync any non-delivery maintenance side effects if any
          const leftoverResult: MaintenanceResult = {
            ...result,
            voidedServiceIds: result.voidedServiceIds.filter((id) => !newServiceIds.has(id)),
            rolledLoans: result.rolledLoans.filter((l) => l.id !== finalLoan?.id),
            addedReminders: result.addedReminders.filter((r) => r.customer_id !== customer.id),
            addedActivity: result.addedActivity.filter((a) => a.customer_id !== customer.id),
          };
          await pushMaintenanceToSupabase(leftoverResult);
        });
      }

      notify({
        title: "Delivery added",
        description: `${customer.name} · ${scooty.model}. Free services and ${result.generatedRemindersCount} reminders scheduled.`,
        variant: "success",
      });

      return { customerId: customer.id, scootyId: scooty.id };
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, runSupabaseWrite, supabaseMode]
  );

  const updateCustomer = useCallback(
    async (
      id: string,
      patch: Partial<Pick<Customer, "name" | "phone" | "email" | "address" | "notes" | "dob">>
    ) => {
      const current = dbRef.current;
      const candidate: RideCareDatabase = {
        ...current,
        customers: current.customers.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      };
      const { db: nextDb, result } = runDailyMaintenance(candidate, todayISO());
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase.from("customers").update(patch).eq("id", id);
          if (error) throw error;
          await pushMaintenanceToSupabase(result);
        });
      }
      notify({ title: "Customer updated", variant: "success" });
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, runSupabaseWrite, supabaseMode]
  );

  const updateScooty = useCallback(
    async (scootyId: string, patch: Partial<Pick<Scooty, "model" | "delivery_date">>) => {
      const current = dbRef.current;
      const target = current.scooties.find((s) => s.id === scootyId);
      if (!target) return;

      const updatedScooty: Scooty = { ...target, ...patch };
      const deliveryChanged =
        Boolean(patch.delivery_date) && patch.delivery_date !== target.delivery_date;

      const todayStr = todayISO();
      const updatedServices = deliveryChanged
        ? current.services.map((svc) => {
            if (svc.scooty_id !== scootyId || svc.km_triggered) {
              return svc;
            }
            if (svc.status !== "pending" && svc.status !== "void") {
              return svc;
            }
            const nextDueDate = addMonthsSafe(updatedScooty.delivery_date, svc.number);
            const withinGrace = todayStr <= getGraceEndDate(nextDueDate);
            return {
              ...svc,
              due_date: nextDueDate,
              status: withinGrace ? ("pending" as const) : svc.status,
              charge: withinGrace ? 0 : svc.charge,
            };
          })
        : current.services;

      const candidate: RideCareDatabase = {
        ...current,
        scooties: current.scooties.map((s) => (s.id === scootyId ? updatedScooty : s)),
        services: updatedServices,
      };
      const { db: nextDb, result } = runDailyMaintenance(candidate, todayStr);

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase.from("scooties").update(patch).eq("id", scootyId);
          if (error) throw error;
          if (deliveryChanged) {
            for (const svc of updatedServices) {
              if (svc.scooty_id !== scootyId) continue;
              const { error: svErr } = await supabase
                .from("services")
                .update({ due_date: svc.due_date, status: svc.status, charge: svc.charge })
                .eq("id", svc.id);
              if (svErr) throw svErr;
            }
          }
          await pushMaintenanceToSupabase(result);
        });
      }
      notify({ title: "Scooty updated", variant: "success" });
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, runSupabaseWrite, supabaseMode]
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
        activity: current.activity.filter((a) => a.customer_id !== id),
      };
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase.from("customers").delete().eq("id", id);
          if (error) throw error;
        });
      }
      notify({ title: "Customer deleted" });
    },
    [notify, persistLocalDb, runSupabaseWrite, supabaseMode]
  );

  const updateScootyKm = useCallback(
    async (scootyId: string, lastKm: number) => {
      const current = dbRef.current;
      const date = todayISO();
      const update = applyOdometer(current, scootyId, lastKm, date);
      if (!update) return;
      const { db: nextDb, result } = runDailyMaintenance(update.db, date);

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase
            .from("scooties")
            .update({ last_km: lastKm, km_updated_at: date })
            .eq("id", scootyId);
          if (error) throw error;
          for (const svc of update.dueNow) {
            const { error: svErr } = await supabase
              .from("services")
              .update({ due_date: svc.due_date, km_triggered: true })
              .eq("id", svc.id);
            if (svErr) throw svErr;
          }
          for (const svc of update.reverted) {
            const { error: revErr } = await supabase
              .from("services")
              .update({ due_date: svc.due_date, km_triggered: false })
              .eq("id", svc.id);
            if (revErr) throw revErr;
          }
          const { error: actErr } = await supabase
            .from("activity_log")
            .upsert(update.entries, { onConflict: "id", ignoreDuplicates: true });
          if (actErr) throw actErr;
          await pushMaintenanceToSupabase(result);
        });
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
    [notify, persistLocalDb, pushMaintenanceToSupabase, runSupabaseWrite, supabaseMode]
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

      const computed = computeServiceState(service, opts.doneDate, { ignoreVoidStatus: true });
      const isVoidOrPaid = opts.markPaid ?? computed.effectiveStatus === "void";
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
        await runSupabaseWrite(nextDb, async () => {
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
            const { error: scErr } = await supabase
              .from("scooties")
              .update({ last_km: opts.kmAtService, km_updated_at: opts.doneDate })
              .eq("id", scooty.id);
            if (scErr) throw scErr;
          }
          await pushMaintenanceToSupabase(result);
        });
      }

      notify({
        title: `Service #${service.number} marked ${nextStatus === "paid" ? "paid (₹100)" : "done"}`,
        description: "Thank-you, feedback and Google review messages are scheduled.",
        variant: "success",
      });
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, runSupabaseWrite, supabaseMode]
  );

  const undoService = useCallback(
    async (serviceId: string) => {
      const current = dbRef.current;
      const service = current.services.find((s) => s.id === serviceId);
      if (!service || (service.status !== "done" && service.status !== "paid")) return;
      const scooty = current.scooties.find((s) => s.id === service.scooty_id);

      const date = todayISO();
      const resetState = computeServiceState(
        { ...service, status: "pending", done_date: null, km_at_service: null, charge: 0 },
        date
      );
      const nextStatus = resetState.effectiveStatus === "void" ? "void" : "pending";
      const nextCharge = nextStatus === "void" ? 100 : 0;

      const updatedService: ServiceRecord = {
        ...service,
        status: nextStatus,
        done_date: null,
        km_at_service: null,
        charge: nextCharge,
      };

      const undoEntry = scooty
        ? makeActivity({
            customer_id: scooty.customer_id,
            scooty_id: scooty.id,
            kind: "service_undone",
            title: `Service ${service.number} reopened`,
            detail: `Reverted to ${nextStatus === "void" ? "void (₹100)" : "pending"}.`,
          })
        : null;

      // Also clear any pending feedback/google_review_service reminders for this service
      const feedbackIds = current.reminders
        .filter(
          (r) =>
            r.ref_id === service.id &&
            r.status === "pending" &&
            (r.type === "service_feedback" || r.type === "google_review_service")
        )
        .map((r) => r.id);

      // If reopening an earlier service while a later pending service was km-triggered,
      // restore the later service's month-based date so two grace clocks don't run together.
      const revertedLaterServices: ServiceRecord[] = [];
      const nextServices = current.services.map((s) => {
        if (s.id === serviceId) return updatedService;
        if (
          scooty &&
          s.scooty_id === service.scooty_id &&
          s.status === "pending" &&
          s.km_triggered &&
          s.number > service.number
        ) {
          const reverted: ServiceRecord = {
            ...s,
            due_date: addMonthsSafe(scooty.delivery_date, s.number),
            km_triggered: false,
          };
          revertedLaterServices.push(reverted);
          return reverted;
        }
        return s;
      });

      const candidate: RideCareDatabase = {
        ...current,
        services: nextServices,
        reminders: current.reminders.filter((r) => !feedbackIds.includes(r.id)),
        activity: undoEntry ? [undoEntry, ...current.activity] : current.activity,
      };
      const { db: nextDb, result } = runDailyMaintenance(candidate, date);

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase
            .from("services")
            .update({
              status: nextStatus,
              done_date: null,
              km_at_service: null,
              charge: nextCharge,
            })
            .eq("id", serviceId);
          if (error) throw error;
          for (const rev of revertedLaterServices) {
            const { error: revErr } = await supabase
              .from("services")
              .update({ due_date: rev.due_date, km_triggered: false })
              .eq("id", rev.id);
            if (revErr) throw revErr;
          }
          if (feedbackIds.length > 0) {
            const { error: remErr } = await supabase
              .from("reminders")
              .delete()
              .in("id", feedbackIds);
            if (remErr) throw remErr;
          }
          if (undoEntry) {
            const { error: actErr } = await supabase.from("activity_log").insert(undoEntry);
            if (actErr) throw actErr;
          }
          await pushMaintenanceToSupabase(result);
        });
      }

      notify({ title: `Service #${service.number} reopened` });
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, runSupabaseWrite, supabaseMode]
  );

  const addLoan = useCallback(
    async (input: NewLoanInput & { customer_id: string; scooty_id: string }) => {
      const current = dbRef.current;
      const scooty = current.scooties.find((s) => s.id === input.scooty_id);
      if (!scooty) throw new Error("Scooty not found");
      if (current.loans.some((l) => l.customer_id === input.customer_id && l.status === "active")) {
        throw new Error("Customer already has an active loan.");
      }

      const loan = buildLoan(
        {
          id: generateUuid(),
          customer_id: input.customer_id,
          scooty_id: input.scooty_id,
          created_at: new Date().toISOString(),
        },
        input,
        scooty.delivery_date
      );

      const loanEntry = makeActivity({
        customer_id: loan.customer_id,
        scooty_id: loan.scooty_id,
        kind: "loan_added",
        title: `${loan.company} loan added`,
        detail: `${formatRupees(loan.emi_amount)} a month for ${loan.tenure_months} months`,
      });
      const candidate: RideCareDatabase = {
        ...current,
        loans: [loan, ...current.loans],
        activity: [loanEntry, ...current.activity],
      };
      const { db: nextDb, result } = runDailyMaintenance(candidate, todayISO());
      const finalLoan = nextDb.loans.find((l) => l.id === loan.id) ?? loan;

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase.from("loans").insert(finalLoan);
          if (error) throw error;
          const { error: actErr } = await supabase
            .from("activity_log")
            .upsert(loanEntry, { onConflict: "id", ignoreDuplicates: true });
          if (actErr) throw actErr;
          await pushMaintenanceToSupabase({
            ...result,
            rolledLoans: result.rolledLoans.filter((l) => l.id !== finalLoan.id),
          });
        });
      }

      notify({
        title: "Loan added",
        description: `${finalLoan.company} · ${formatRupees(finalLoan.emi_amount)} · ${loanProgressLabel(finalLoan)}.`,
        variant: "success",
      });
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, runSupabaseWrite, supabaseMode]
  );

  const updateLoan = useCallback(
    async (
      loanId: string,
      patch: Partial<
        Pick<Loan, "company" | "emi_amount" | "tenure_months" | "emis_paid" | "next_emi_date">
      >
    ) => {
      const current = dbRef.current;
      const target = current.loans.find((l) => l.id === loanId);
      if (!target) return;

      const updatedLoan = applyLoanEdits(target, patch);

      const editEntry = makeActivity({
        customer_id: target.customer_id,
        scooty_id: target.scooty_id,
        kind: "loan_edited",
        title: "Loan details updated",
        detail: `${updatedLoan.company} · ${formatRupees(updatedLoan.emi_amount)} · ${loanProgressLabel(updatedLoan)}`,
      });

      const candidate: RideCareDatabase = {
        ...current,
        loans: current.loans.map((l) => (l.id === loanId ? updatedLoan : l)),
        activity: [editEntry, ...current.activity],
      };
      const { db: nextDb, result } = runDailyMaintenance(candidate, todayISO());

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const finalLoan = nextDb.loans.find((l) => l.id === loanId) ?? updatedLoan;
          const { error } = await supabase
            .from("loans")
            .update({
              company: finalLoan.company,
              emi_amount: finalLoan.emi_amount,
              tenure_months: finalLoan.tenure_months,
              emis_paid: finalLoan.emis_paid,
              next_emi_date: finalLoan.next_emi_date,
              emi_day: finalLoan.emi_day ?? null,
              status: finalLoan.status,
            })
            .eq("id", loanId);
          if (error) throw error;
          const { error: actErr } = await supabase.from("activity_log").insert(editEntry);
          if (actErr) throw actErr;
          await pushMaintenanceToSupabase(result);
        });
      }

      notify({ title: "Loan updated", variant: "success" });
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, runSupabaseWrite, supabaseMode]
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
        await runSupabaseWrite(nextDb, async () => {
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
          const { error: actErr } = await supabase.from("activity_log").insert(paidEntry);
          if (actErr) throw actErr;
          await pushMaintenanceToSupabase(result);
        });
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
    [notify, persistLocalDb, pushMaintenanceToSupabase, runSupabaseWrite, supabaseMode]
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
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase
            .from("loans")
            .update({ status: "closed" })
            .eq("id", loanId);
          if (error) throw error;
          const { error: actErr } = await supabase.from("activity_log").insert(closedEntry);
          if (actErr) throw actErr;
          await pushMaintenanceToSupabase(result);
        });
      }
      notify({ title: "Loan marked closed" });
    },
    [notify, persistLocalDb, pushMaintenanceToSupabase, runSupabaseWrite, supabaseMode]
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
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase
            .from("reminders")
            .update({ message_text: messageText })
            .eq("id", id);
          if (error) throw error;
        });
      }
      notify({ title: "Message text saved", variant: "success" });
    },
    [notify, persistLocalDb, runSupabaseWrite, supabaseMode]
  );

  const markRemindersStatus = useCallback(
    async (ids: string[], status: ReminderStatus, channel: ReminderChannel = null) => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const current = dbRef.current;
      const sentAt = status === "sent" ? new Date().toISOString() : null;
      const channelFor = (r: Reminder): ReminderChannel =>
        status === "sent" ? channel ?? latestChannel(r) : null;
      const nextDb: RideCareDatabase = {
        ...current,
        reminders: current.reminders.map((r) =>
          idSet.has(r.id)
            ? { ...r, status, channel: channelFor(r), sent_at: sentAt }
            : r
        ),
      };
      let write: Promise<void>;
      if (!supabaseMode) {
        write = persistLocalDb(nextDb);
      } else {
        const idsByChannel = new Map<ReminderChannel, string[]>();
        for (const r of current.reminders) {
          if (!idSet.has(r.id)) continue;
          const key = channelFor(r);
          idsByChannel.set(key, [...(idsByChannel.get(key) ?? []), r.id]);
        }
        write = runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          for (const [ch, groupIds] of idsByChannel) {
            const { error } = await supabase
              .from("reminders")
              .update({ status, channel: ch, sent_at: sentAt })
              .in("id", groupIds);
            if (error) throw error;
          }
        });
      }
      await write;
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
    [notify, persistLocalDb, runSupabaseWrite, supabaseMode]
  );

  const markReminderStatus = useCallback(
    (id: string, status: ReminderStatus, channel: ReminderChannel = null) =>
      markRemindersStatus([id], status, channel),
    [markRemindersStatus]
  );

  const markRemindersOpened = useCallback(
    async (ids: string[], channel: "whatsapp" | "sms") => {
      if (ids.length === 0) return;
      const idSet = new Set(ids);
      const openedAt = new Date().toISOString();
      const current = dbRef.current;
      const touched = current.reminders
        .filter((r) => idSet.has(r.id))
        .map((r) => withChannelUsed(r, channel, openedAt));
      const touchedById = new Map(touched.map((r) => [r.id, r]));
      const nextDb: RideCareDatabase = {
        ...current,
        reminders: current.reminders.map((r) => touchedById.get(r.id) ?? r),
      };
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase.rpc("merge_reminder_channel_log", {
            p_ids: touched.map((r) => r.id),
            p_channel: channel,
            p_used_at: openedAt,
          });
          if (error) throw error;
        });
      }
    },
    [persistLocalDb, runSupabaseWrite, supabaseMode]
  );

  const postEmailApi = useCallback(
    async (body: { reminderId?: string; reminderIds?: string[]; messageText?: string }) => {
      const res = await fetch("/api/email/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });

      const contentType = res.headers.get("content-type") || "";
      const payload = contentType.includes("application/json")
        ? ((await res.json()) as { ok?: boolean; simulated?: boolean; error?: string })
        : { error: res.status === 401 ? "Session expired. Please sign in again." : "Email request failed." };

      if (!res.ok) {
        notify({
          title: "Email failed",
          description: payload.error || "Could not send email.",
          variant: "error",
        });
        return null;
      }
      return payload;
    },
    [notify]
  );

  const sendReminderEmail = useCallback(
    async (id: string) => {
      const current = dbRef.current;
      const rem = current.reminders.find((r) => r.id === id);
      if (!rem) return;

      const payload = await postEmailApi({ reminderId: id, messageText: rem.message_text });
      if (!payload) return;

      const nowIso = new Date().toISOString();
      setDb((prev) => {
        const updated: RideCareDatabase = {
          ...prev,
          reminders: prev.reminders.map((r) =>
            r.id === id ? withChannelUsed(r, "email", nowIso) : r
          ),
        };
        if (supabaseMode) writeOfflineCache(updated);
        return updated;
      });
      broadcastDemoSync();

      notify({
        title: payload.simulated ? "Email logged (Demo Mode)" : "Email sent via Gmail",
        description: payload.simulated
          ? "Set GMAIL_USER and GMAIL_APP_PASSWORD in .env.local to deliver real emails."
          : "Customer notified in English & Bengali. Tap Mark sent when you are done with every channel.",
        variant: "success",
      });
    },
    [broadcastDemoSync, notify, postEmailApi, supabaseMode]
  );

  const sendCombinedReminderEmail = useCallback(
    async (ids: string[], messageText: string) => {
      if (ids.length === 0) return;
      const payload = await postEmailApi({ reminderIds: ids, messageText });
      if (!payload) return;

      const idSet = new Set(ids);
      const nowIso = new Date().toISOString();
      setDb((prev) => {
        const updated: RideCareDatabase = {
          ...prev,
          reminders: prev.reminders.map((r) =>
            idSet.has(r.id) ? withChannelUsed(r, "email", nowIso) : r
          ),
        };
        if (supabaseMode) writeOfflineCache(updated);
        return updated;
      });
      broadcastDemoSync();

      notify({
        title: payload.simulated
          ? `Combined email logged (${ids.length}, Demo Mode)`
          : `Combined email sent (${ids.length}) via Gmail`,
        variant: "success",
      });
    },
    [broadcastDemoSync, notify, postEmailApi, supabaseMode]
  );

  const scheduleFestivalWish = useCallback(
    async (input: ScheduleFestivalInput): Promise<number> => {
      const current = dbRef.current;
      const businessName = current.settings.business_name || "RideCare Motors";
      const nowIso = new Date().toISOString();
      const date = todayISO();

      const activeLoanCustomers = new Set(
        current.loans.filter((l) => l.status === "active").map((l) => l.customer_id)
      );
      const recentCutoff = addMonthsSafe(date, -3);
      const recentCustomers = new Set(
        current.scooties
          .filter((s) => s.delivery_date >= recentCutoff)
          .map((s) => s.customer_id)
      );

      const targets = current.customers.filter((c) => {
        if (input.audience === "active_loan") return activeLoanCustomers.has(c.id);
        if (input.audience === "recent_90d") return recentCustomers.has(c.id);
        return true;
      });

      const existingKeys = new Set(
        current.reminders.map((r) => `${r.type}|${r.ref_id ?? ""}|${r.due_date}`)
      );

      const scootyByCustomer = new Map(current.scooties.map((s) => [s.customer_id, s]));
      const added: Reminder[] = [];
      const addedActivity: ActivityEntry[] = [];
      for (const customer of targets) {
        const refId = deterministicUuid(
          `festival|${input.festivalName.trim().toLowerCase()}|${input.dueDate}|${customer.id}`
        );
        const key = `festival_wish|${refId}|${input.dueDate}`;
        if (existingKeys.has(key)) continue;
        existingKeys.add(key);

        const scooty = scootyByCustomer.get(customer.id);
        const model = scooty?.model || "Scooty";

        const en = input.textEn
          .replaceAll("{customer_name}", customer.name)
          .replaceAll("{model}", model)
          .replaceAll("{business_name}", businessName)
          .trim();
        const bn = input.textBn
          .replaceAll("{customer_name}", customer.name)
          .replaceAll("{model}", model)
          .replaceAll("{business_name}", businessName)
          .trim();

        added.push({
          id: generateUuid(),
          customer_id: customer.id,
          type: "festival_wish",
          ref_id: refId,
          due_date: input.dueDate,
          status: "pending",
          channel: null,
          sent_at: null,
          opened_at: null,
          opened_channel: null,
          channel_log: {},
          message_text: joinBilingualMessage(en, bn),
          created_at: nowIso,
        });
        addedActivity.push(
          makeActivity({
            customer_id: customer.id,
            scooty_id: scooty?.id ?? null,
            kind: "wish_scheduled",
            title: `${input.festivalName} wish scheduled`,
            detail: `Queued for ${formatDisplayDate(input.dueDate)}`,
          })
        );
      }

      if (added.length === 0) {
        notify({
          title: "Already scheduled",
          description: "All matching customers already have this festival wish for that date.",
        });
        return 0;
      }

      const nextDb: RideCareDatabase = {
        ...current,
        reminders: [...added, ...current.reminders],
        activity: [...addedActivity, ...current.activity],
      };

      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase
            .from("reminders")
            .upsert(added, { onConflict: "type,ref_id,due_date", ignoreDuplicates: true });
          if (error) throw error;
          if (addedActivity.length > 0) {
            const { error: actErr } = await supabase
              .from("activity_log")
              .upsert(addedActivity, { onConflict: "id", ignoreDuplicates: true });
            if (actErr) throw actErr;
          }
        });
      }

      notify({
        title: `${input.festivalName} wishes scheduled`,
        description: `${added.length} bilingual messages queued for ${formatDisplayDate(input.dueDate)}.`,
        variant: "success",
      });
      return added.length;
    },
    [notify, persistLocalDb, runSupabaseWrite, supabaseMode]
  );

  const updateSettings = useCallback(
    async (
      patch: Partial<
        Pick<
          AppSettings,
          | "owner_name"
          | "business_name"
          | "sender_email"
          | "google_review_link"
          | "booking_link"
          | "daily_email_fallback"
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
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase.from("settings").upsert(updatedSettings);
          if (error) throw error;
        });
      }
      notify({ title: "Settings saved", variant: "success" });
    },
    [notify, persistLocalDb, runSupabaseWrite, supabaseMode]
  );

  const updateTemplate = useCallback(
    async (type: ReminderType, textEn: string, textBn: string) => {
      const current = dbRef.current;
      const nowIso = new Date().toISOString();
      const foundExisting = current.templates.find((t) => t.type === type);
      const updatedEntry: MessageTemplate = foundExisting
        ? { ...foundExisting, text_en: textEn, text_bn: textBn, updated_at: nowIso }
        : {
            ...(DEFAULT_TEMPLATES.find((t) => t.type === type) ?? {
              type,
              label: type,
              text_en: textEn,
              text_bn: textBn,
            }),
            text_en: textEn,
            text_bn: textBn,
            updated_at: nowIso,
          };

      const nextTemplates = foundExisting
        ? current.templates.map((t) => (t.type === type ? updatedEntry : t))
        : [...current.templates, updatedEntry];

      const nextDb: RideCareDatabase = {
        ...current,
        templates: nextTemplates,
      };
      if (!supabaseMode) {
        await persistLocalDb(nextDb);
      } else {
        await runSupabaseWrite(nextDb, async () => {
          const supabase = createSupabaseBrowserClient();
          const { error } = await supabase.from("templates").upsert(updatedEntry);
          if (error) throw error;
        });
      }
      notify({ title: "Template updated", variant: "success" });
    },
    [notify, persistLocalDb, runSupabaseWrite, supabaseMode]
  );

  const refreshPendingMessages = useCallback(async () => {
    const current = dbRef.current;
    const { reminders, updated } = refreshPendingReminderMessages(current, todayISO());
    if (updated.length === 0) {
      notify({
        title: "Pending messages are already up to date",
        description: "No pending reminders needed re-rendering.",
      });
      return 0;
    }

    const nextDb: RideCareDatabase = { ...current, reminders };
    if (!supabaseMode) {
      await persistLocalDb(nextDb);
    } else {
      await runSupabaseWrite(nextDb, async () => {
        const supabase = createSupabaseBrowserClient();
        const BATCH = 20;
        for (let i = 0; i < updated.length; i += BATCH) {
          await Promise.all(
            updated.slice(i, i + BATCH).map(async (item) => {
              const { error } = await supabase
                .from("reminders")
                .update({ message_text: item.message_text })
                .eq("id", item.id);
              if (error) throw error;
            })
          );
        }
      });
    }

    notify({
      title: `Refreshed ${updated.length} pending message${updated.length === 1 ? "" : "s"}`,
      description: "Pending reminders now use your latest templates and links.",
      variant: "success",
    });
    return updated.length;
  }, [notify, persistLocalDb, runSupabaseWrite, supabaseMode]);

  const value: RideCareContextValue = useMemo(
    () => ({
      db,
      loading,
      mode,
      today,
      isOffline,
      usingCachedData,
      lastSyncedAt,
      toasts,
      dismissToast,
      notify,
      addDelivery,
      runAutoCheck,
      loadCustomerActivity,
      loadAllActivity,
      updateCustomer,
      updateScooty,
      deleteCustomer,
      updateScootyKm,
      completeService,
      undoService,
      addLoan,
      updateLoan,
      advanceLoanEmi,
      closeLoan,
      updateReminderText,
      markReminderStatus,
      markRemindersStatus,
      markRemindersOpened,
      sendReminderEmail,
      sendCombinedReminderEmail,
      scheduleFestivalWish,
      updateSettings,
      updateTemplate,
      refreshPendingMessages,
      addDeliveryOpen,
      setAddDeliveryOpen,
      openAddDelivery,
    }),
    [
      db,
      loading,
      mode,
      today,
      isOffline,
      usingCachedData,
      lastSyncedAt,
      toasts,
      dismissToast,
      notify,
      addDelivery,
      runAutoCheck,
      loadCustomerActivity,
      loadAllActivity,
      updateCustomer,
      updateScooty,
      deleteCustomer,
      updateScootyKm,
      completeService,
      undoService,
      addLoan,
      updateLoan,
      advanceLoanEmi,
      closeLoan,
      updateReminderText,
      markReminderStatus,
      markRemindersStatus,
      markRemindersOpened,
      sendReminderEmail,
      sendCombinedReminderEmail,
      scheduleFestivalWish,
      updateSettings,
      updateTemplate,
      refreshPendingMessages,
      addDeliveryOpen,
      openAddDelivery,
    ]
  );

  return <RideCareContext.Provider value={value}>{children}</RideCareContext.Provider>;
}

export function useRideCare() {
  const ctx = useContext(RideCareContext);
  if (!ctx) {
    throw new Error("useRideCare must be used inside RideCareProvider");
  }
  return ctx;
}
