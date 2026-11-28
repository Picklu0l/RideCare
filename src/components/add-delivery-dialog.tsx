"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Bike, CalendarCheck, Landmark, UserRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { useRideCare } from "@/components/ridecare-provider";
import { addDays } from "@/lib/utils";

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mb-3 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.14em] text-muted">
      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-brand-soft text-brand">
        {icon}
      </span>
      {children}
    </div>
  );
}

function AddDeliveryForm({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { today, addDelivery, notify } = useRideCare();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [model, setModel] = useState("");
  const [regNo, setRegNo] = useState("");
  const [chassisNo, setChassisNo] = useState("");
  const [deliveryDate, setDeliveryDate] = useState(today);
  const [hasLoan, setHasLoan] = useState(false);
  const [loanCompany, setLoanCompany] = useState("");
  const [nextEmiDate, setNextEmiDate] = useState(addDays(today, 30));
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !model.trim() || !deliveryDate) {
      notify({
        title: "Missing details",
        description: "Name, phone, scooty and delivery date are required.",
        variant: "error",
      });
      return;
    }
    if (hasLoan && !nextEmiDate) {
      notify({ title: "Add the EMI date", variant: "error" });
      return;
    }
    setSubmitting(true);
    try {
      const { customerId } = await addDelivery({
        name,
        phone,
        email,
        model,
        reg_no: regNo,
        chassis_no: chassisNo,
        delivery_date: deliveryDate,
        hasLoan,
        loanCompany,
        nextEmiDate: hasLoan ? nextEmiDate : undefined,
      });
      onClose();
      router.push(`/customers/${customerId}`);
    } catch (err) {
      notify({
        title: "Could not save delivery",
        description: err instanceof Error ? err.message : "Please try again.",
        variant: "error",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <section>
        <SectionTitle icon={<UserRound className="h-3.5 w-3.5" />}>Customer</SectionTitle>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="ad-name">Full name</Label>
            <Input
              id="ad-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Subhajit Chatterjee"
              autoComplete="off"
              required
            />
          </div>
          <div>
            <Label htmlFor="ad-phone">Phone</Label>
            <Input
              id="ad-phone"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98300 00000"
              required
            />
          </div>
          <div>
            <Label htmlFor="ad-email">
              Email <span className="font-normal text-faint">(optional)</span>
            </Label>
            <Input
              id="ad-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
            />
          </div>
        </div>
      </section>

      <section>
        <SectionTitle icon={<Bike className="h-3.5 w-3.5" />}>Scooty</SectionTitle>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Label htmlFor="ad-model">Model</Label>
            <Input
              id="ad-model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="e.g. Honda Activa 6G"
              required
            />
          </div>
          <div>
            <Label htmlFor="ad-reg">
              Reg. no. <span className="font-normal text-faint">(optional)</span>
            </Label>
            <Input
              id="ad-reg"
              value={regNo}
              onChange={(e) => setRegNo(e.target.value)}
              placeholder="WB 02 AB 1234"
              className="uppercase placeholder:normal-case"
            />
          </div>
          <div>
            <Label htmlFor="ad-chassis">
              Chassis no. <span className="font-normal text-faint">(optional)</span>
            </Label>
            <Input
              id="ad-chassis"
              value={chassisNo}
              onChange={(e) => setChassisNo(e.target.value)}
              className="uppercase"
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="ad-date">Delivery date</Label>
            <Input
              id="ad-date"
              type="date"
              value={deliveryDate}
              onChange={(e) => setDeliveryDate(e.target.value)}
              required
            />
          </div>
        </div>
      </section>

      <section>
        <SectionTitle icon={<Landmark className="h-3.5 w-3.5" />}>Loan EMI</SectionTitle>
        <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line-strong bg-surface-2 px-4 py-3">
          <span className="text-sm font-semibold text-ink">This scooty is on a loan</span>
          <span
            className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
              hasLoan ? "bg-brand" : "bg-line-strong"
            }`}
          >
            <input
              type="checkbox"
              checked={hasLoan}
              onChange={(e) => setHasLoan(e.target.checked)}
              className="peer sr-only"
            />
            <span
              className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${
                hasLoan ? "left-[22px]" : "left-0.5"
              }`}
            />
          </span>
        </label>
        {hasLoan && (
          <div className="mt-3.5 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
            <div>
              <Label htmlFor="ad-company">
                Finance company <span className="font-normal text-faint">(optional)</span>
              </Label>
              <Input
                id="ad-company"
                value={loanCompany}
                onChange={(e) => setLoanCompany(e.target.value)}
                placeholder="e.g. Bajaj Finserv"
              />
            </div>
            <div>
              <Label htmlFor="ad-emi">Next EMI date</Label>
              <Input
                id="ad-emi"
                type="date"
                value={nextEmiDate}
                onChange={(e) => setNextEmiDate(e.target.value)}
                required
              />
            </div>
          </div>
        )}
      </section>

      <div className="flex items-start gap-3 rounded-xl bg-accent-soft px-4 py-3 text-[13px] leading-relaxed text-accent-ink">
        <CalendarCheck className="mt-0.5 h-4 w-4 shrink-0" />
        <span>
          Saving creates the customer, three free services (1, 2 and 3 months with a 10-day grace)
          and every English and Bengali reminder on its date.
        </span>
      </div>

      <div className="flex items-center justify-end gap-2.5">
        <Button type="button" variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" size="lg" disabled={submitting}>
          {submitting ? "Saving…" : "Save delivery"}
        </Button>
      </div>
    </form>
  );
}

export function AddDeliveryDialog() {
  const { addDeliveryOpen, setAddDeliveryOpen } = useRideCare();

  return (
    <Dialog open={addDeliveryOpen} onOpenChange={setAddDeliveryOpen}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New delivery</DialogTitle>
          <DialogDescription>Add the customer and their scooty in one go.</DialogDescription>
        </DialogHeader>

        {addDeliveryOpen && <AddDeliveryForm onClose={() => setAddDeliveryOpen(false)} />}
      </DialogContent>
    </Dialog>
  );
}
