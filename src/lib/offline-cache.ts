import type { RideCareDatabase } from "@/types/ridecare";

const LEGACY_LOCALSTORAGE_KEY = "ridecare:offline-snapshot:v1";
const DB_NAME = "ridecare-offline";
const DB_VERSION = 1;
const STORE_NAME = "snapshots";
const SNAPSHOT_KEY = "latest";

export interface OfflineSnapshot {
  savedAt: string;
  db: RideCareDatabase;
}

function clearLegacyLocalStorage() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEGACY_LOCALSTORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
}

function openSnapshotDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || typeof window.indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function clearOfflineSnapshot(): Promise<void> {
  clearLegacyLocalStorage();
  const idb = await openSnapshotDb();
  if (!idb) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(SNAPSHOT_KEY);
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        resolve();
      };
    } catch {
      idb.close();
      resolve();
    }
  });
}

export async function readOfflineSnapshot(): Promise<OfflineSnapshot | null> {
  const idb = await openSnapshotDb();
  if (idb) {
    const found = await new Promise<OfflineSnapshot | null>((resolve) => {
      try {
        const tx = idb.transaction(STORE_NAME, "readonly");
        const req = tx.objectStore(STORE_NAME).get(SNAPSHOT_KEY);
        req.onsuccess = () => {
          const val = req.result as OfflineSnapshot | undefined;
          idb.close();
          if (val?.db && Array.isArray(val.db.customers)) resolve(val);
          else resolve(null);
        };
        req.onerror = () => {
          idb.close();
          resolve(null);
        };
      } catch {
        idb.close();
        resolve(null);
      }
    });
    if (found) return found;
  }

  // One-time migration fallback from legacy localStorage snapshot if present
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LEGACY_LOCALSTORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OfflineSnapshot;
    if (parsed?.db && Array.isArray(parsed.db.customers)) {
      return parsed;
    }
  } catch {
    // Ignore malformed legacy cache
  }
  return null;
}

export async function writeOfflineSnapshot(db: RideCareDatabase): Promise<string> {
  const savedAt = new Date().toISOString();
  clearLegacyLocalStorage();
  const idb = await openSnapshotDb();
  if (!idb) return savedAt;
  await new Promise<void>((resolve) => {
    try {
      const tx = idb.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put({ savedAt, db } satisfies OfflineSnapshot, SNAPSHOT_KEY);
      tx.oncomplete = () => {
        idb.close();
        resolve();
      };
      tx.onerror = () => {
        idb.close();
        resolve();
      };
    } catch {
      idb.close();
      resolve();
    }
  });
  return savedAt;
}
