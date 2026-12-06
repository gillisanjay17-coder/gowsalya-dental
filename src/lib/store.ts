import { useSyncExternalStore } from "react";
import type { AuditLog, DB, Role } from "./types";
import { buildSeed, defaultSettings } from "./seed";
import { safeStorage, todayISO, uid } from "./utils";

/**
 * Local data repository.
 * The app runs fully offline against this store (persisted in localStorage) so the clinic can try it
 * without a backend. Every write goes through `mutate`, which also writes the audit log.
 * `supabase/migrations/*.sql` holds the matching Postgres schema (tables, sequences, RLS) for production.
 */
const KEY = "gdc-db-v1";
const SESSION_KEY = "gdc-session-v1";

let db: DB = load();
let version = 0;
const listeners = new Set<() => void>();

function load(): DB {
  try {
    const raw = safeStorage.get(KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as DB;
      parsed.settings = { ...defaultSettings(), ...parsed.settings, modules: { ...defaultSettings().modules, ...parsed.settings?.modules } };
      return parsed;
    }
  } catch {
    /* fall through to seed */
  }
  const seeded = buildSeed();
  persist(seeded);
  return seeded;
}

let persistTimer: number | undefined;
function persist(d: DB) {
  try {
    safeStorage.set(KEY, JSON.stringify(d));
  } catch (e) {
    console.error("Could not save — storage full?", e);
    toast("Storage is full. Remove large X-ray uploads or export a backup.", "error");
  }
}
function schedulePersist() {
  window.clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => persist(db), 150);
}

function emit() {
  version++;
  listeners.forEach((l) => l());
}

export function getDb(): DB {
  return db;
}

export function useDb<T>(selector: (d: DB) => T): T {
  // Snapshot is the whole db object (replaced immutably on every mutate), then selected.
  const snap = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => db,
  );
  return selector(snap);
}

/* ---------- Session (role / user) ---------- */
export interface Session {
  role: Role;
  user: string;
  dark: boolean;
  sidebarCollapsed: boolean;
}
let session: Session = (() => {
  try {
    const s = safeStorage.get(SESSION_KEY);
    if (s) return JSON.parse(s) as Session;
  } catch {
    /* ignore */
  }
  return { role: "doctor", user: "Dr. Gowsalya", dark: false, sidebarCollapsed: false };
})();
const sessionListeners = new Set<() => void>();
export function useSession(): Session {
  return useSyncExternalStore(
    (cb) => {
      sessionListeners.add(cb);
      return () => sessionListeners.delete(cb);
    },
    () => session,
  );
}
export function setSession(patch: Partial<Session>) {
  session = { ...session, ...patch };
  safeStorage.set(SESSION_KEY, JSON.stringify(session));
  sessionListeners.forEach((l) => l());
}
export function getSession() {
  return session;
}

/* ---------- Writes ---------- */
type Draft = DB;
export interface AuditInfo {
  action: AuditLog["action"];
  entity: string;
  detail: string;
  patientId?: string;
}

/** Apply a change immutably-ish (structuredClone), persist, and log it. */
export function mutate(fn: (d: Draft) => void, audit?: AuditInfo) {
  const next = structuredClone(db);
  fn(next);
  if (audit) {
    next.audit.unshift({ id: uid(), at: new Date().toISOString(), user: session.user, role: session.role, ...audit });
    if (next.audit.length > 2000) next.audit.length = 2000;
  }
  db = next;
  schedulePersist();
  emit();
}

const pad = (n: number) => String(n).padStart(5, "0");
/**
 * Sequence generators. Counters only ever increase (never reused, even if a record is soft-deleted).
 * In Supabase these are Postgres functions over a per-year counter row locked FOR UPDATE.
 */
export function nextNumber(d: Draft, kind: "op" | "inv" | "est" | "rcpt"): string {
  const year = todayISO().slice(0, 4);
  const c = d.counters[kind];
  c[year] = (c[year] || 0) + 1;
  const prefix =
    kind === "op" ? d.settings.opPrefix : kind === "inv" ? d.settings.invPrefix : kind === "est" ? d.settings.estPrefix : "RCP";
  return `${prefix}-${year}-${pad(c[year])}`;
}

export function resetDemoData() {
  db = buildSeed();
  persist(db);
  emit();
}

export function exportBackup() {
  return JSON.stringify(db, null, 2);
}
export function importBackup(json: string) {
  const parsed = JSON.parse(json) as DB;
  if (!parsed.patients || !parsed.counters) throw new Error("Not a Gowsalya Dental Care backup file");
  db = parsed;
  persist(db);
  emit();
}

/* ---------- Toasts ---------- */
export interface Toast {
  id: string;
  text: string;
  kind: "success" | "error" | "info";
}
let toasts: Toast[] = [];
const toastListeners = new Set<() => void>();
export function toast(text: string, kind: Toast["kind"] = "success") {
  const t = { id: uid(), text, kind };
  toasts = [...toasts, t];
  toastListeners.forEach((l) => l());
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id);
    toastListeners.forEach((l) => l());
  }, 3200);
}
export function useToasts() {
  return useSyncExternalStore(
    (cb) => {
      toastListeners.add(cb);
      return () => toastListeners.delete(cb);
    },
    () => toasts,
  );
}

// keep `version` referenced for debugging in devtools
(window as unknown as { __gdc?: () => unknown }).__gdc = () => ({ version, db });
