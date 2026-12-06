import type { Appointment, CaseSheet, DB, Estimate, Invoice, InvoiceStatus, Patient, Settings, TreatmentPlan } from "./types";
import { CONDITIONS } from "./types";
import { addDays, diffDays, fmtTime, toMin, todayISO, weekday } from "./utils";

export function latestCaseSheet(db: DB, patientId: string): CaseSheet | undefined {
  const visits = db.visits.filter((v) => v.patientId === patientId);
  const sheets = db.caseSheets.filter((c) => c.patientId === patientId && !c.deletedAt);
  return sheets.sort((a, b) => {
    const va = visits.find((v) => v.id === a.visitId)?.visitNo ?? 0;
    const vb = visits.find((v) => v.id === b.visitId)?.visitNo ?? 0;
    return vb - va || b.createdAt.localeCompare(a.createdAt);
  })[0];
}

export interface Alert {
  key: string;
  label: string;
  level: "red" | "amber";
  note: string;
}
/** Every positive medical history item becomes an alert badge. */
export function patientAlerts(db: DB, patientId: string): Alert[] {
  const cs = latestCaseSheet(db, patientId);
  if (!cs) return [];
  const out: Alert[] = [];
  const c = cs.medical.conditions;
  const labels: Record<string, string> = {
    diabetes: "Diabetic",
    bp: "BP",
    thyroid: "Thyroid",
    cardiovascular: "Cardiac",
    gastrointestinal: "GI",
    respiratory: "Respiratory",
  };
  const red = new Set(["diabetes", "bp", "cardiovascular"]);
  for (const { key } of CONDITIONS) {
    const e = c[key];
    if (!e?.yes) continue;
    if (key === "others") {
      const short = e.note.length > 34 ? e.note.slice(0, 32) + "…" : e.note;
      out.push({ key, label: `Others: ${short || "see notes"}`, level: "amber", note: e.note });
    } else {
      const thinner = key === "cardiovascular" && /thinner|aspirin|clopidogrel|warfarin|ecosprin/i.test(e.note);
      const pace = key === "cardiovascular" && /pacemaker/i.test(e.note);
      out.push({ key, label: labels[key] + (thinner ? " · Blood thinner" : pace ? " · Pacemaker" : ""), level: red.has(key) ? "red" : "amber", note: e.note });
    }
  }
  if (cs.medical.allergies.trim()) out.unshift({ key: "allergy", label: `Allergy: ${cs.medical.allergies.split(/[,(]/)[0].trim()}`, level: "red", note: cs.medical.allergies });
  if (cs.medical.pregnancy === "Pregnant" || cs.medical.pregnancy === "Lactating")
    out.push({ key: "pregnancy", label: cs.medical.pregnancy, level: "amber", note: "Avoid X-rays in the first trimester; check drug safety." });
  return out;
}

/* ---------- Money ---------- */
export function invoiceTotals(inv: Invoice) {
  const subtotal = inv.items.reduce((a, l) => a + l.qty * l.unitPrice - (l.discount || 0), 0);
  const afterDisc = Math.max(0, subtotal - (inv.discount || 0));
  const tax = (afterDisc * (inv.taxPct || 0)) / 100;
  const grand = Math.round((afterDisc + tax) * 100) / 100;
  const paid = inv.payments.reduce((a, p) => a + p.amount, 0);
  const balance = inv.cancelled ? 0 : Math.max(0, Math.round((grand - paid) * 100) / 100);
  let status: InvoiceStatus = "Unpaid";
  if (inv.cancelled) status = "Cancelled";
  else if (paid >= grand && grand > 0) status = "Paid";
  else if (paid > 0) status = "Partially Paid";
  return { subtotal, discount: inv.discount || 0, tax, grand, paid, balance, status };
}

export function estimateTotals(e: Pick<Estimate, "items" | "overallDiscType" | "overallDiscValue" | "taxPct">) {
  const lines = e.items.map((l) => {
    const gross = l.qty * l.unitPrice;
    const disc = l.discType === "percent" ? (gross * l.discValue) / 100 : l.discValue;
    return Math.max(0, gross - disc);
  });
  const subtotal = lines.reduce((a, b) => a + b, 0);
  const overall = e.overallDiscType === "percent" ? (subtotal * e.overallDiscValue) / 100 : e.overallDiscValue;
  const afterDisc = Math.max(0, subtotal - overall);
  const tax = (afterDisc * e.taxPct) / 100;
  return { lines, subtotal, overall, tax, grand: Math.round((afterDisc + tax) * 100) / 100 };
}

export function patientBalance(db: DB, patientId: string) {
  return db.invoices.filter((i) => i.patientId === patientId && !i.deletedAt).reduce((a, i) => a + invoiceTotals(i).balance, 0);
}

export function planProgress(plan?: TreatmentPlan) {
  if (!plan || !plan.items.length) return { planned: 0, inProgress: 0, completed: 0, pct: 0, total: 0 };
  const planned = plan.items.filter((i) => i.status === "Planned").length;
  const inProgress = plan.items.filter((i) => i.status === "In Progress").length;
  const completed = plan.items.filter((i) => i.status === "Completed").length;
  const pct = Math.round(((completed + inProgress * 0.5) / plan.items.length) * 100);
  return { planned, inProgress, completed, pct, total: plan.items.length };
}
export function activePlan(db: DB, patientId: string) {
  const plans = db.plans.filter((p) => p.patientId === patientId && !p.deletedAt);
  return plans.find((p) => p.selected) || plans[0];
}

/* ---------- Doctor's workflow ---------- */
export type StageState = "done" | "progress" | "pending";
export const STAGES = [
  { key: "details", label: "Patient Details", tab: "case-sheet" },
  { key: "plan", label: "Treatment Plan", tab: "treatment-plan" },
  { key: "estimate", label: "Cost Estimation", tab: "cost-estimation" },
  { key: "medicine", label: "Medicine (Tablet)", tab: "medicine" },
  { key: "appointment", label: "Appointment Booking", tab: "appointments" },
  { key: "bill", label: "Bill Generation", tab: "bills" },
] as const;
export type StageKey = (typeof STAGES)[number]["key"];

export function workflow(db: DB, patientId: string): Record<StageKey, StageState> {
  const today = todayISO();
  const cs = latestCaseSheet(db, patientId);
  const stepsDone = cs ? Object.values(cs.steps).filter(Boolean).length : 0;
  const plan = activePlan(db, patientId);
  const prog = planProgress(plan);
  const ests = db.estimates.filter((e) => e.patientId === patientId && !e.deletedAt);
  const rx = db.prescriptions.filter((r) => r.patientId === patientId && !r.deletedAt);
  const appts = db.appointments.filter((a) => a.patientId === patientId && !a.deletedAt);
  const invs = db.invoices.filter((i) => i.patientId === patientId && !i.deletedAt && !i.cancelled);

  const details: StageState = stepsDone === 5 ? "done" : stepsDone > 0 ? "progress" : "pending";
  const planS: StageState = !plan || !prog.total ? "pending" : prog.completed === prog.total ? "done" : "progress";
  const estS: StageState = ests.some((e) => e.status === "Accepted") ? "done" : ests.some((e) => e.status === "Draft" || e.status === "Shared") ? "progress" : "pending";
  const medS: StageState = rx.length ? "done" : "pending";
  const inChair = appts.some((a) => a.date === today && (a.status === "Checked-in" || a.status === "In Chair"));
  const upcoming = appts.some((a) => a.date >= today && ["Scheduled", "Confirmed"].includes(a.status));
  const completedAny = appts.some((a) => a.status === "Completed");
  const apptS: StageState = inChair ? "progress" : upcoming || (completedAny && planS === "done") ? "done" : completedAny ? "progress" : "pending";
  const billS: StageState = !invs.length ? "pending" : invs.every((i) => invoiceTotals(i).status === "Paid") ? "done" : "progress";
  return { details, plan: planS, estimate: estS, medicine: medS, appointment: apptS, bill: billS };
}

/* ---------- Appointment rules ---------- */
export const ACTIVE_APPT = ["Scheduled", "Confirmed", "Checked-in", "In Chair", "Completed"] as const;

export function slotProblem(db: DB, a: Pick<Appointment, "date" | "time" | "duration" | "id">, settings: Settings): string | null {
  const s = toMin(a.time);
  const e = s + a.duration;
  const h = settings.hours;
  if (settings.sundayOff && weekday(a.date) === 0) return "The clinic is closed on Sundays.";
  const hol = settings.holidays.find((x) => x.date === a.date);
  if (hol) return `The clinic is closed for ${hol.name}.`;
  if (s < toMin(h.start) || e > toMin(h.end)) return `Outside working hours (${fmtTime(h.start)} – ${fmtTime(h.end)}).`;
  if (s < toMin(h.lunchEnd) && e > toMin(h.lunchStart)) return `Overlaps the lunch break (${fmtTime(h.lunchStart)} – ${fmtTime(h.lunchEnd)}).`;
  const clash = db.appointments.find(
    (x) =>
      x.id !== a.id &&
      !x.deletedAt &&
      x.date === a.date &&
      (ACTIVE_APPT as readonly string[]).includes(x.status) &&
      toMin(x.time) < e &&
      toMin(x.time) + x.duration > s,
  );
  if (clash) {
    const p = db.patients.find((pp) => pp.id === clash.patientId);
    return `Double booking: ${p?.name ?? "another patient"} is booked at ${fmtTime(clash.time)} (${clash.duration} min).`;
  }
  return null;
}

export function nextFreeSlot(db: DB, date: string, duration: number, settings: Settings, from?: string): { date: string; time: string } | null {
  for (let d = 0; d < 21; d++) {
    const day = addDays(date, d);
    let start = toMin(settings.hours.start);
    if (d === 0 && from) start = Math.max(start, Math.ceil(toMin(from) / 15) * 15);
    for (let m = start; m + duration <= toMin(settings.hours.end); m += 15) {
      const t = `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
      if (!slotProblem(db, { id: "__new", date: day, time: t, duration }, settings)) return { date: day, time: t };
    }
  }
  return null;
}

export function nextAppointment(db: DB, patientId: string) {
  const t = todayISO();
  return db.appointments
    .filter((a) => a.patientId === patientId && !a.deletedAt && a.date >= t && ["Scheduled", "Confirmed", "Checked-in", "In Chair"].includes(a.status))
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];
}
export function lastVisit(db: DB, patientId: string) {
  const t = todayISO();
  const past = db.appointments
    .filter((a) => a.patientId === patientId && a.status === "Completed" && a.date <= t)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const visit = db.visits.filter((v) => v.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))[0];
  const d = [past?.date, visit?.date].filter(Boolean).sort().pop();
  return d as string | undefined;
}

export function searchPatients(db: DB, q: string): Patient[] {
  const s = q.trim().toLowerCase();
  if (!s) return [];
  const digits = s.replace(/\D/g, "");
  return db.patients
    .filter((p) => !p.deletedAt)
    .filter(
      (p) =>
        p.name.toLowerCase().includes(s) ||
        p.opNumber.toLowerCase().includes(s) ||
        (digits.length >= 3 && (p.phone.includes(digits) || p.opNumber.replace(/\D/g, "").endsWith(digits))),
    )
    .slice(0, 8);
}

export function daysUntil(iso: string) {
  return diffDays(iso, todayISO());
}

/** Medicines that clash with a patient's recorded allergies. */
export function allergyConflict(allergies: string, med: { name: string; generic: string; allergyTags: string[] }): string | null {
  const a = allergies.toLowerCase();
  if (!a.trim()) return null;
  const tokens = a.split(/[^a-z]+/).filter((t) => t.length > 2);
  const hit = med.allergyTags.find((t) => a.includes(t)) || tokens.find((t) => med.generic.toLowerCase().includes(t) || med.name.toLowerCase().includes(t));
  if (hit) return `${med.name} (${med.generic}) may conflict with the recorded allergy: “${allergies}”.`;
  if (/nsaid|aspirin/.test(a) && med.allergyTags.includes("nsaid")) return `${med.name} is an NSAID and the patient has an NSAID/aspirin allergy.`;
  return null;
}
