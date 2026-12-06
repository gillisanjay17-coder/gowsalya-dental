import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function uid(prefix = ""): string {
  const r = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return prefix ? `${prefix}_${r}` : r;
}

/* ---------- Dates (Asia/Kolkata, DD/MM/YYYY, 12-hour) ---------- */
const TZ = "Asia/Kolkata";

/** Today's date as YYYY-MM-DD in Asia/Kolkata */
export function todayISO(): string {
  return isoInTZ(new Date());
}
export function isoInTZ(d: Date): string {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  return p; // en-CA gives YYYY-MM-DD
}
export function nowTimeHM(): string {
  return new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date());
}
export function addDays(iso: string, n: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}
export function diffDays(a: string, b: string): number {
  const pa = Date.UTC(+a.slice(0, 4), +a.slice(5, 7) - 1, +a.slice(8, 10));
  const pb = Date.UTC(+b.slice(0, 4), +b.slice(5, 7) - 1, +b.slice(8, 10));
  return Math.round((pa - pb) / 86400000);
}
export function weekday(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun
}
export function startOfWeek(iso: string): string {
  const wd = weekday(iso);
  return addDays(iso, wd === 0 ? -6 : 1 - wd); // Monday
}
export function fmtDate(iso?: string | null): string {
  if (!iso) return "—";
  const s = iso.slice(0, 10);
  const [y, m, d] = s.split("-");
  if (!y || !m || !d) return iso;
  return `${d}/${m}/${y}`;
}
export function fmtDateLong(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function fmtTime(hm?: string | null): string {
  if (!hm) return "—";
  const [h, m] = hm.split(":").map(Number);
  const ap = h >= 12 ? "PM" : "AM";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, "0")} ${ap}`;
}
export function fmtDateTime(isoTs: string): string {
  const d = new Date(isoTs);
  const date = new Intl.DateTimeFormat("en-GB", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(d);
  const time = new Intl.DateTimeFormat("en-IN", { timeZone: TZ, hour: "numeric", minute: "2-digit", hour12: true }).format(d);
  return `${date}, ${time.toUpperCase()}`;
}
export function toMin(hm: string): number {
  const [h, m] = hm.split(":").map(Number);
  return h * 60 + m;
}
export function fromMin(n: number): string {
  return `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;
}
export function ageFromDob(dob: string): number {
  const t = todayISO();
  let a = +t.slice(0, 4) - +dob.slice(0, 4);
  if (t.slice(5) < dob.slice(5)) a--;
  return Math.max(0, a);
}

/* ---------- Money (Indian format ₹1,25,000.00) ---------- */
const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2 });
const inr0 = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });
export const money = (n: number) => inr.format(Math.round(n * 100) / 100);
export const money0 = (n: number) => inr0.format(Math.round(n));
export const num = (n: number) => new Intl.NumberFormat("en-IN").format(n);

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join("");
}

const AVATAR_TINTS = ["#EAF2FE", "#F2EDFE", "#FDEEF1", "#FEF7E3", "#E6F4F3", "#E8F7EE"];
const AVATAR_INK = ["#2F5FC4", "#6A4BD6", "#C2456A", "#9A6B00", "#07767B", "#15803D"];
export function avatarColors(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const i = h % AVATAR_TINTS.length;
  return { bg: AVATAR_TINTS[i], fg: AVATAR_INK[i] };
}

export function downloadFile(name: string, content: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export function toCSV(rows: (string | number)[][]): string {
  return "﻿" + rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\r\n");
}
export function toXLS(rows: (string | number)[][], sheet = "Sheet1"): string {
  const esc = (s: unknown) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<html xmlns:x="urn:schemas-microsoft-com:office:excel"><head><meta charset="utf-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>${sheet}</x:Name></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head><body><table>${rows
    .map((r, i) => `<tr>${r.map((c) => (i === 0 ? `<th>${esc(c)}</th>` : `<td>${esc(c)}</td>`)).join("")}</tr>`)
    .join("")}</table></body></html>`;
}

export function waLink(phone: string, text: string) {
  const p = phone.replace(/\D/g, "");
  const full = p.length === 10 ? `91${p}` : p;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

/** localStorage that never throws: falls back to memory when storage is blocked (sandboxed iframes, private mode). */
const memStore = new Map<string, string>();
export const safeStorage = {
  get(key: string): string | null {
    try { return window.localStorage.getItem(key); } catch { return memStore.get(key) ?? null; }
  },
  set(key: string, value: string): void {
    try { window.localStorage.setItem(key, value); } catch (e) {
      memStore.set(key, value);
      if (e instanceof DOMException && e.name === "QuotaExceededError") throw e; // real "storage full"
    }
  },
  remove(key: string): void {
    try { window.localStorage.removeItem(key); } catch { /* ignore */ }
    memStore.delete(key);
  },
};
