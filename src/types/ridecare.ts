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
  km_updated_at?: string | null; // YYYY-MM-DD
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
  km_triggered?: boolean; // became due early because the odometer reached km_target
  created_at: string;
}

export interface Loan {
  id: string;
  customer_id: string;
  scooty_id: string | null;
  company: string;
  loan_ref_id: string;
  emi_amount: number; // rupees per month
  tenure_months: number;
  emis_paid: number;
  start_date: string; // YYYY-MM-DD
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
  opened_at?: string | null; // WhatsApp / SMS was opened for this reminder (ISO)
  opened_channel?: ReminderChannel;
  message_text: string;
  created_at: string;
}

export type ActivityKind =
  | "odometer"
  | "service_due_km"
  | "loan_added"
  | "emi_paid"
  | "loan_closed";

export interface ActivityEntry {
  id: string;
  customer_id: string;
  scooty_id: string | null;
  kind: ActivityKind;
  title: string;
  detail: string;
  occurred_at: string; // ISO timestamp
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
  activity: ActivityEntry[];
  templates: MessageTemplate[];
  settings: AppSettings;
}

export interface AddDeliveryInput {
  name: string;
  phone: string;
  email?: string;
  model: string;
  reg_no?: string;
  chassis_no?: string;
  delivery_date: string;
  hasLoan: boolean;
  loan?: NewLoanInput;
}

export interface NewLoanInput {
  company: string;
  emi_amount: number;
  tenure_months: number;
  start_date: string;
  next_emi_date: string;
  emis_paid?: number;
}
