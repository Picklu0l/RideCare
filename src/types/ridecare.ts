export type ServiceStatus = "pending" | "done" | "void" | "paid";
export type LoanStatus = "active" | "closed";
export type ReminderStatus = "pending" | "sent" | "skipped";
export type ReminderChannel = "whatsapp" | "sms" | "email" | null;

export type ReminderType =
  | "delivery_thanks"
  | "google_review_delivery"
  | "service_reminder_7d"
  | "service_due"
  | "service_grace_ending"
  | "service_void"
  | "service_feedback"
  | "google_review_service"
  | "booking_link"
  | "emi_3d"
  | "emi_1d"
  | "emi_due";

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email: string | null;
  address: string | null;
  notes: string;
  created_at: string;
}

export interface Scooty {
  id: string;
  customer_id: string;
  model: string;
  reg_no: string;
  chassis_no: string;
  delivery_date: string; // YYYY-MM-DD
  last_km: number;
  notes: string;
  created_at: string;
}

export interface ServiceRecord {
  id: string;
  scooty_id: string;
  number: 1 | 2 | 3;
  due_date: string; // YYYY-MM-DD
  km_target: 500 | 1000 | 1500;
  status: ServiceStatus;
  done_date: string | null;
  km_at_service: number | null;
  charge: number;
  created_at: string;
}

export interface Loan {
  id: string;
  customer_id: string;
  scooty_id: string | null;
  company: string;
  loan_ref_id: string;
  emi_day: number; // 1..31
  next_emi_date: string; // YYYY-MM-DD
  status: LoanStatus;
  created_at: string;
}

export interface Reminder {
  id: string;
  customer_id: string;
  type: ReminderType;
  ref_id: string | null;
  due_date: string; // YYYY-MM-DD
  status: ReminderStatus;
  channel: ReminderChannel;
  sent_at: string | null;
  message_text: string;
  created_at: string;
}

export interface MessageTemplate {
  type: ReminderType;
  label: string;
  text_en: string;
  text_bn: string;
  updated_at: string;
}

export interface AppSettings {
  id: string;
  owner_name: string;
  business_name: string;
  owner_phone: string;
  sender_email: string;
  google_review_link: string;
  booking_link: string;
  updated_at: string;
}

export interface RideCareDatabase {
  customers: Customer[];
  scooties: Scooty[];
  services: ServiceRecord[];
  loans: Loan[];
  reminders: Reminder[];
  templates: MessageTemplate[];
  settings: AppSettings;
}

export interface AddDeliveryInput {
  mode: "new" | "existing";
  existingCustomerId?: string;
  name?: string;
  phone?: string;
  email?: string;
  address?: string;
  customerNotes?: string;
  model: string;
  reg_no: string;
  chassis_no: string;
  delivery_date: string;
  last_km: number;
  scootyNotes?: string;
  hasLoan: boolean;
  loanCompany?: string;
  loanRefId?: string;
  emiDay?: number;
  nextEmiDate?: string;
}
