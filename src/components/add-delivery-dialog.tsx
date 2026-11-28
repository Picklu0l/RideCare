"use client";

import React, { useEffect, useState } from "react";
import { CalendarCheck, CheckCircle2, Landmark, Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { useRideCare } from "@/components/ridecare-provider";
import { addMonthsSafe, formatDisplayDate, nextMonthlyDateForDay } from "@/lib/utils";

const POPULAR_MODELS = [
  "Honda Activa 6G",
  "TVS Jupiter 125",
  "Suzuki Access 125",
  "TVS Ntorq 125",
  "Ather Rizta Z",
  "Bajaj Chetak 2903",
];

export function AddDeliveryDialog() {
  const {
    db,
    today,
    addDelivery,
    addDeliveryOpen,
    setAddDeliveryOpen,
    preselectedCustomerId,
    notify,
  } = useRideCare();

  const [customerMode, setCustomerMode] = useState<"new" | "existing">("new");
  const [existingCustomerId, setExistingCustomerId] = useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [address, setAddress] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");

  const [model, setModel] = useState("Honda Activa 6G");
  const [regNo, setRegNo] = useState("");
  const [chassisNo, setChassisNo] = useState("");
  const [deliveryDate, setDeliveryDate] = useState(today);
  const [lastKm, setLastKm] = useState("10");
  const [scootyNotes, setScootyNotes] = useState("");

  const [hasLoan, setHasLoan] = useState(false);
  const [loanCompany, setLoanCompany] = useState("Bajaj Finserv");
  const [loanRefId, setLoanRefId] = useState("");
  const [emiDay, setEmiDay] = useState("5");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (addDeliveryOpen) {
      if (preselectedCustomerId) {
        setCustomerMode("existing");
        setExistingCustomerId(preselectedCustomerId);
      } else {
        setCustomerMode("new");
        setExistingCustomerId(db.customers[0]?.id || "");
      }
      setDeliveryDate(today);
    }
  }, [addDeliveryOpen, preselectedCustomerId, db.customers, today]);

  const parsedEmiDay = Math.min(31, Math.max(1, Number(emiDay) || 5));
  const previewNextEmi = nextMonthlyDateForDay(deliveryDate || today, parsedEmiDay);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (customerMode === "new" && (!name.trim() || !phone.trim())) {
      notify({
        title: "Customer name & phone required",
        variant: "error",
      });
      return;
    }
    if (!model.trim()) {
      notify({ title: "Scooty model required", variant: "error" });
      return;
    }

    setSubmitting(true);
    try {
      await addDelivery({
        mode: customerMode,
        existingCustomerId,
        name,
        phone,
        email,
        address,
        customerNotes,
        model,
        reg_no: regNo,
        chassis_no: chassisNo,
        delivery_date: deliveryDate || today,
        last_km: Number(lastKm) || 0,
        scootyNotes,
        hasLoan,
        loanCompany,
        loanRefId,
        emiDay: parsedEmiDay,
        nextEmiDate: previewNextEmi,
      });

      setName("");
      setPhone("");
      setEmail("");
      setAddress("");
      setCustomerNotes("");
      setRegNo("");
      setChassisNo("");
      setLastKm("10");
      setScootyNotes("");
      setHasLoan(false);
      setLoanRefId("");
      setAddDeliveryOpen(false);
    } catch (err) {
      notify({
        title: "Could not save delivery",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={addDeliveryOpen} onOpenChange={setAddDeliveryOpen}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-teal-50 text-teal-700">
              <Plus className="h-4 w-4" />
            </span>
            Add New Delivery
          </DialogTitle>
          <DialogDescription>
            Creates customer (or links existing), scooty, 3 free services, optional loan, and EN+BN reminder schedule.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Customer Selection */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                1. Customer Details
              </span>
              {db.customers.length > 0 && (
                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setCustomerMode("new")}
                    className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                      customerMode === "new"
                        ? "bg-teal-700 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    New Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomerMode("existing")}
                    className={`px-2.5 py-1 rounded-md font-medium transition cursor-pointer ${
                      customerMode === "existing"
                        ? "bg-teal-700 text-white"
                        : "text-slate-600 hover:text-slate-900"
                    }`}
                  >
                    Existing ({db.customers.length})
                  </button>
                </div>
              )}
            </div>

            {customerMode === "existing" ? (
              <div>
                <Label htmlFor="existing-customer">Select Customer</Label>
                <select
                  id="existing-customer"
                  value={existingCustomerId}
                  onChange={(e) => setExistingCustomerId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-teal-600"
                >
                  {db.customers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="del-name">Full Name *</Label>
                  <Input
                    id="del-name"
                    required
                    placeholder="e.g., Sourav Mukherjee"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="del-phone">Phone (WhatsApp / SMS) *</Label>
                  <Input
                    id="del-phone"
                    required
                    placeholder="+91 98300 00000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="del-email">Email (for auto-cron)</Label>
                  <Input
                    id="del-email"
                    type="email"
                    placeholder="Optional"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
                <div>
                  <Label htmlFor="del-address">Address</Label>
                  <Input
                    id="del-address"
                    placeholder="Area / Locality"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Scooty Details */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
            <span className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
              2. Scooty & Delivery
            </span>

            <div>
              <Label htmlFor="del-model">Scooty Model *</Label>
              <Input
                id="del-model"
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g., Honda Activa 6G"
              />
              <div className="flex flex-wrap gap-1.5 mt-2">
                {POPULAR_MODELS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setModel(m)}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium border transition cursor-pointer ${
                      model === m
                        ? "bg-teal-50 border-teal-300 text-teal-800"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label htmlFor="del-reg">Registration No.</Label>
                <Input
                  id="del-reg"
                  placeholder="WB 02 XX 1234 (or pending)"
                  value={regNo}
                  onChange={(e) => setRegNo(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="del-chassis">Chassis No.</Label>
                <Input
                  id="del-chassis"
                  placeholder="ME4JF505..."
                  value={chassisNo}
                  onChange={(e) => setChassisNo(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="del-date">Delivery Date *</Label>
                <Input
                  id="del-date"
                  type="date"
                  required
                  value={deliveryDate}
                  onChange={(e) => setDeliveryDate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="del-km">Odometer at Delivery (km)</Label>
                <Input
                  id="del-km"
                  type="number"
                  min={0}
                  value={lastKm}
                  onChange={(e) => setLastKm(e.target.value)}
                />
              </div>
            </div>

            <div>
              <Label htmlFor="del-notes">Delivery Notes (optional)</Label>
              <Textarea
                id="del-notes"
                rows={2}
                placeholder="Color, accessories, helmet handed over..."
                value={scootyNotes}
                onChange={(e) => setScootyNotes(e.target.value)}
                className="min-h-[60px]"
              />
            </div>
          </div>

          {/* Loan EMI Toggle */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Landmark className="h-4 w-4 text-amber-600" />
                <div>
                  <span className="block text-sm font-semibold text-slate-800">
                    Loan / EMI Reminders
                  </span>
                  <span className="block text-xs text-slate-500">
                    Tracks EMI date only (no amount tracking)
                  </span>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasLoan}
                  onChange={(e) => setHasLoan(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
                />
                <span className="text-xs font-medium text-slate-700">Financed</span>
              </label>
            </div>

            {hasLoan && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                <div>
                  <Label htmlFor="loan-company">Finance Company *</Label>
                  <Input
                    id="loan-company"
                    required={hasLoan}
                    value={loanCompany}
                    onChange={(e) => setLoanCompany(e.target.value)}
                    placeholder="Bajaj Finserv"
                  />
                </div>
                <div>
                  <Label htmlFor="loan-ref">Loan Ref ID</Label>
                  <Input
                    id="loan-ref"
                    value={loanRefId}
                    onChange={(e) => setLoanRefId(e.target.value)}
                    placeholder="BF-KOL-..."
                  />
                </div>
                <div>
                  <Label htmlFor="loan-emi-day">Monthly EMI Day (1-31)</Label>
                  <Input
                    id="loan-emi-day"
                    type="number"
                    min={1}
                    max={31}
                    value={emiDay}
                    onChange={(e) => setEmiDay(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Schedule Preview */}
          <div className="rounded-xl border border-teal-200 bg-teal-50/70 p-3.5 text-xs text-teal-900 space-y-1.5">
            <div className="flex items-center gap-1.5 font-semibold">
              <CalendarCheck className="h-4 w-4 text-teal-700" />
              Auto-Generated Schedule Preview
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5 text-teal-800">
              <span>• Service 1 (500 km): {formatDisplayDate(addMonthsSafe(deliveryDate || today, 1))}</span>
              <span>• Service 2 (1000 km): {formatDisplayDate(addMonthsSafe(deliveryDate || today, 2))}</span>
              <span>• Service 3 (1500 km): {formatDisplayDate(addMonthsSafe(deliveryDate || today, 3))}</span>
            </div>
            <div className="text-teal-700">
              +10 days grace per service (₹100 after void) · EN & BN welcome, service, review
              {hasLoan ? `, and EMI (${formatDisplayDate(previewNextEmi)})` : ""} reminders.
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAddDeliveryOpen(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting}>
              <CheckCircle2 className="h-4 w-4" />
              {submitting ? "Saving..." : "Save Delivery & Schedule"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
