import fs from "node:fs";
import path from "node:path";
import type { RideCareDatabase } from "@/types/ridecare";
import { createSeedDatabase } from "@/lib/seed-data";
import { normalizeLoan } from "@/lib/loan";
import { REMINDER_TYPE_META, mergeDefaultTemplates } from "@/lib/templates";

const DB_PATH = process.env.RIDECARE_LOCAL_DB_PATH || "/tmp/ridecare-v1-local-db.json";

export function readLocalDb(): RideCareDatabase {
  try {
    if (fs.existsSync(/*turbopackIgnore: true*/ DB_PATH)) {
      const raw = fs.readFileSync(/*turbopackIgnore: true*/ DB_PATH, "utf8");
      const parsed = JSON.parse(raw) as RideCareDatabase;
      if (parsed && Array.isArray(parsed.customers) && parsed.settings) {
        return {
          ...parsed,
          loans: (parsed.loans || []).map(normalizeLoan),
          reminders: (parsed.reminders || []).filter((r) => r.type in REMINDER_TYPE_META),
          activity: parsed.activity || [],
          templates: mergeDefaultTemplates(parsed.templates || [], new Date().toISOString()),
        };
      }
    }
  } catch {
    // Fall back to fresh seed if file is missing or unreadable
  }
  const seed = createSeedDatabase();
  writeLocalDb(seed);
  return seed;
}

export function writeLocalDb(db: RideCareDatabase): RideCareDatabase {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const tmpPath = `${DB_PATH}.${process.pid}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(db, null, 2), "utf8");
  fs.renameSync(tmpPath, DB_PATH);
  return db;
}

export function resetLocalDb(): RideCareDatabase {
  const seed = createSeedDatabase();
  return writeLocalDb(seed);
}
