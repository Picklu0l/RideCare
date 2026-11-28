import type {
  ActivityEntry,
  AppSettings,
  Customer,
  Loan,
  MessageTemplate,
  RideCareDatabase,
  Scooty,
  ServiceRecord,
} from "@/types/ridecare";
import { DEFAULT_TEMPLATES } from "@/lib/templates";
import { makeActivity } from "@/lib/activity-entry";
import {
  VOID_SERVICE_CHARGE,
  generateScootyServices,
  runDailyMaintenance,
} from "@/lib/schedule";
import { addDays, addMonthsSafe, todayISO } from "@/lib/utils";

interface SeedCustomer {
  name: string;
  phone: string;
  email: string | null;
  address: string;
  notes: string;
  scooty: {
    model: string;
    reg_no: string;
    chassis_no: string;
    delivery_date: string;
    last_km: number;
    notes: string;
  };
  services?: Array<
    Partial<Pick<ServiceRecord, "due_date" | "status" | "done_date" | "km_at_service" | "charge">>
  >;
  loan?: {
    company: string;
    amount: number;
    tenure: number;
    paid: number;
    start: string;
    nextEmi: string;
  };
}

/**
 * Demo data built relative to "today" so every reminder type has a live example on the
 * Messages page: one scooty per customer.
 */
export function createSeedDatabase(): RideCareDatabase {
  const today = todayISO();
  const nowIso = new Date().toISOString();
  const dueIn = (days: number, n = 1) => {
    const due = addDays(today, days);
    return { due, delivery: addMonthsSafe(due, -n) };
  };

  const settings: AppSettings = {
    id: "default",
    owner_name: "Biswajit Howladar",
    business_name: "RideCare Motors",
    owner_phone: "+919830011223",
    sender_email: "ridecare.motors@gmail.com",
    google_review_link: "https://g.page/r/ridecare-motors/review",
    booking_link: "https://ridecare-motors.example.com/book",
    updated_at: nowIso,
  };

  const templates: MessageTemplate[] = DEFAULT_TEMPLATES.map((t) => ({
    ...t,
    updated_at: nowIso,
  }));

  const soon = dueIn(7);
  const dueToday = dueIn(0);
  const lastGrace = dueIn(-10);
  const justVoid = dueIn(-11);
  const doneYesterday = dueIn(-2);
  const doneTwoDays = dueIn(-3);
  const olderVoid = dueIn(-40);

  const seeds: SeedCustomer[] = [
    {
      name: "Arindam Ghosh",
      phone: "+919903477612",
      email: "arindam.ghosh@example.com",
      address: "212 Dum Dum Park, Kolkata 700055",
      notes: "Delivered today. Prefers WhatsApp in Bengali.",
      scooty: {
        model: "TVS Ntorq 125",
        reg_no: "WB 08 K 5520",
        chassis_no: "MD626EG58P1L91034",
        delivery_date: today,
        last_km: 4,
        notes: "Race XP · Nardo Grey",
      },
      loan: {
        company: "Bajaj Finance",
        amount: 3850,
        tenure: 24,
        paid: 0,
        start: today,
        nextEmi: addDays(today, 24),
      },
    },
    {
      name: "Moumita Chakraborty",
      phone: "+919836511094",
      email: null,
      address: "14 Shibpur Tram Depot, Howrah 711102",
      notes: "Prefers a Bengali voice note follow-up.",
      scooty: {
        model: "Bajaj Chetak 2903",
        reg_no: "WB 12 BM 6045",
        chassis_no: "MD2B72BX0RCM31004",
        delivery_date: addDays(today, -3),
        last_km: 42,
        notes: "Indigo Metallic",
      },
      loan: {
        company: "Akasa Finance",
        amount: 4200,
        tenure: 18,
        paid: 0,
        start: addDays(today, -3),
        nextEmi: addDays(today, 3),
      },
    },
    {
      name: "Subhajit Chatterjee",
      phone: "+919831044512",
      email: "subhajit.c@example.com",
      address: "BE-42, Salt Lake Sector I, Kolkata 700064",
      notes: "Prefers Saturday morning slot. Regular on maintenance.",
      scooty: {
        model: "Honda Activa 6G",
        reg_no: "WB 02 AQ 4821",
        chassis_no: "ME4JF505AMK112233",
        delivery_date: soon.delivery,
        last_km: 455,
        notes: "Matte Axis Grey · Guard fitted",
      },
      services: [{ due_date: soon.due }],
      loan: {
        company: "Bajaj Finance",
        amount: 3200,
        tenure: 12,
        paid: 2,
        start: addMonthsSafe(addDays(today, 1), -3),
        nextEmi: addDays(today, 1),
      },
    },
    {
      name: "Ananya Roy",
      phone: "+919874512390",
      email: "ananya.roy@example.com",
      address: "18 Diamond Harbour Rd, Behala, Kolkata 700034",
      notes: "Free service falls today. Confirm slot on WhatsApp.",
      scooty: {
        model: "TVS Jupiter 125",
        reg_no: "WB 06 T 9104",
        chassis_no: "MD626BG49N1K88210",
        delivery_date: dueToday.delivery,
        last_km: 512,
        notes: "Dawn Orange",
      },
      services: [{ due_date: dueToday.due }],
      loan: {
        company: "Akasa Finance",
        amount: 5100,
        tenure: 12,
        paid: 11,
        start: addMonthsSafe(today, -11),
        nextEmi: today,
      },
    },
    {
      name: "Debashis Mondal",
      phone: "+919748231109",
      email: null,
      address: "Colony More, Barasat, North 24 Parganas",
      notes: "No email. Reach via WhatsApp or SMS.",
      scooty: {
        model: "Suzuki Access 125",
        reg_no: "WB 24 AC 3319",
        chassis_no: "MB8DP11ALN8300412",
        delivery_date: lastGrace.delivery,
        last_km: 560,
        notes: "Pearl Mirage White",
      },
      services: [{ due_date: lastGrace.due }],
    },
    {
      name: "Rituparna Sen",
      phone: "+919051288741",
      email: "rituparna.sen@example.com",
      address: "45A Gariahat Rd, Ballygunge, Kolkata 700019",
      notes: "Missed the free service window. Very responsive on email.",
      scooty: {
        model: "Ather Rizta Z",
        reg_no: "WB 02 AS 7740",
        chassis_no: "MYHA8200ZRK004819",
        delivery_date: justVoid.delivery,
        last_km: 640,
        notes: "Siachen White · Pro Pack",
      },
      services: [{ due_date: justVoid.due }],
    },
    {
      name: "Sourav Dutta",
      phone: "+919163220871",
      email: "sourav.dutta@example.com",
      address: "9 Lake Gardens, Kolkata 700045",
      notes: "Came in for service #1 yesterday.",
      scooty: {
        model: "Hero Pleasure+ Xtec",
        reg_no: "WB 02 AT 1192",
        chassis_no: "MBLJAW210PGK77102",
        delivery_date: doneYesterday.delivery,
        last_km: 520,
        notes: "Pearl Silver White",
      },
      services: [
        {
          due_date: doneYesterday.due,
          status: "done",
          done_date: addDays(today, -1),
          km_at_service: 520,
        },
      ],
    },
    {
      name: "Priyanka Bose",
      phone: "+919830567720",
      email: "priyanka.bose@example.com",
      address: "27 Jodhpur Park, Kolkata 700068",
      notes: "Service #1 done two days ago.",
      scooty: {
        model: "Honda Dio",
        reg_no: "WB 04 AG 2208",
        chassis_no: "ME4JK49CPNK300518",
        delivery_date: doneTwoDays.delivery,
        last_km: 505,
        notes: "Sports Red",
      },
      services: [
        {
          due_date: doneTwoDays.due,
          status: "done",
          done_date: addDays(today, -2),
          km_at_service: 505,
        },
      ],
    },
    {
      name: "Rahul Saha",
      phone: "+919432108865",
      email: null,
      address: "3 Kestopur Main Rd, Kolkata 700101",
      notes: "Service #1 lapsed (Rs 100). Service #2 in grace period.",
      scooty: {
        model: "Yamaha Fascino 125",
        reg_no: "WB 74 BC 8812",
        chassis_no: "ME1SEK1HXN2005533",
        delivery_date: addMonthsSafe(olderVoid.due, -1),
        last_km: 980,
        notes: "Matte Black",
      },
      services: [
        { due_date: olderVoid.due, status: "void", charge: VOID_SERVICE_CHARGE },
        { due_date: addDays(today, -6) },
      ],
    },
  ];

  const customers: Customer[] = [];
  const scooties: Scooty[] = [];
  const services: ServiceRecord[] = [];
  const loans: Loan[] = [];
  const activity: ActivityEntry[] = [];

  seeds.forEach((seed, i) => {
    const n = i + 1;
    const customer: Customer = {
      id: `cust-${n}`,
      name: seed.name,
      phone: seed.phone,
      email: seed.email,
      address: seed.address,
      notes: seed.notes,
      created_at: seed.scooty.delivery_date + "T09:30:00.000Z",
    };
    const scooty: Scooty = {
      id: `scooty-${n}`,
      customer_id: customer.id,
      ...seed.scooty,
      km_updated_at: seed.scooty.last_km > 0 ? addDays(today, -1) : null,
      created_at: seed.scooty.delivery_date + "T10:00:00.000Z",
    };
    customers.push(customer);
    scooties.push(scooty);

    generateScootyServices(scooty.id, scooty.delivery_date).forEach((svc, idx) => {
      const override = seed.services?.[idx] ?? {};
      services.push({ ...svc, id: `svc-${n}-${svc.number}`, ...override });
    });

    if (seed.scooty.last_km > 0) {
      activity.push(
        makeActivity(
          {
            customer_id: customer.id,
            scooty_id: scooty.id,
            kind: "odometer",
            title: `Odometer set to ${seed.scooty.last_km.toLocaleString("en-IN")} km`,
            detail: "Recorded at the showroom.",
          },
          `${addDays(today, -1)}T11:15:00.000Z`
        )
      );
    }

    if (seed.loan) {
      for (let i = 1; i <= Math.min(seed.loan.paid, 3); i += 1) {
        const emiNo = seed.loan.paid - i + 1;
        const when = addMonthsSafe(seed.loan.nextEmi, -i);
        activity.push(
          makeActivity(
            {
              customer_id: customer.id,
              scooty_id: scooty.id,
              kind: "emi_paid",
              title: `EMI ${emiNo} of ${seed.loan.tenure} paid`,
              detail: `${seed.loan.company} · ₹${seed.loan.amount.toLocaleString("en-IN")} · due ${when}`,
            },
            `${when}T12:00:00.000Z`
          )
        );
      }
      const emiDay = Number(seed.loan.nextEmi.slice(8, 10));
      loans.push({
        id: `loan-${n}`,
        customer_id: customer.id,
        scooty_id: scooty.id,
        company: seed.loan.company,
        loan_ref_id: "",
        emi_amount: seed.loan.amount,
        tenure_months: seed.loan.tenure,
        emis_paid: seed.loan.paid,
        start_date: seed.loan.start,
        emi_day: emiDay,
        next_emi_date: seed.loan.nextEmi,
        status: "active",
        created_at: scooty.created_at,
      });
    }
  });

  const base: RideCareDatabase = {
    customers,
    scooties,
    services,
    loans,
    reminders: [],
    activity,
    templates,
    settings,
  };

  const { db } = runDailyMaintenance(base, today);

  return {
    ...db,
    reminders: db.reminders.map((r) =>
      r.due_date < today
        ? { ...r, status: "sent", channel: "whatsapp", sent_at: r.due_date + "T05:30:00.000Z" }
        : r
    ),
  };
}
