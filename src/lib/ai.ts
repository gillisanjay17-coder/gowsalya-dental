import type { DB, Role } from "./types";
import { activePlan, invoiceTotals, latestCaseSheet, patientAlerts, planProgress, searchPatients, workflow, STAGES } from "./clinic";
import { examSummary } from "./dental";
import { fmtDate, fmtTime, money, todayISO } from "./utils";

/**
 * Offline assistant. Answers from clinic data the current role is allowed to read.
 * Replace `answer()` with a call to an LLM API later; keep the same role filter on the context you send.
 */
export function answer(q: string, db: DB, role: Role, patientId?: string | null): string {
  const s = q.toLowerCase();
  const t = todayISO();
  const pid = patientId || searchPatients(db, q.replace(/summar(y|ize)|patient|what'?s pending\??|draft (estimate|prescription)/gi, "").trim())[0]?.id;
  const p = pid ? db.patients.find((x) => x.id === pid) : undefined;

  if (/schedule|today|appointment|queue/.test(s) && !/pending dues/.test(s)) {
    const list = db.appointments.filter((a) => a.date === t && !["Cancelled", "Rescheduled"].includes(a.status)).sort((a, b) => a.time.localeCompare(b.time));
    if (!list.length) return "There are no appointments today.";
    const left = list.filter((a) => ["Scheduled", "Confirmed", "Checked-in"].includes(a.status)).length;
    return `Today (${fmtDate(t)}) has ${list.length} appointments, ${left} still to be seen:\n` +
      list.map((a) => {
        const pp = db.patients.find((x) => x.id === a.patientId)!;
        return `• ${fmtTime(a.time)} — ${pp.name} (${pp.opNumber}) · ${a.purpose} · ${a.status}`;
      }).join("\n");
  }
  if (/due|pending payment|balance|outstanding|collection/.test(s)) {
    const rows = db.invoices.filter((i) => !i.cancelled).map((i) => ({ i, t: invoiceTotals(i) })).filter((x) => x.t.balance > 0).sort((a, b) => b.t.balance - a.t.balance);
    const total = rows.reduce((a, r) => a + r.t.balance, 0);
    const collected = db.invoices.flatMap((i) => i.payments).filter((pp) => pp.date === t).reduce((a, pp) => a + pp.amount, 0);
    return `Pending dues total ${money(total)} across ${rows.length} bills. Collected today: ${money(collected)}.\n` +
      rows.slice(0, 8).map((r) => {
        const pp = db.patients.find((x) => x.id === r.i.patientId)!;
        return `• ${pp.name} (${pp.opNumber}) — ${r.i.number}: ${money(r.t.balance)} due`;
      }).join("\n");
  }
  if (!p) return "Tell me which patient — type a name, OP Number or phone. For example: “Summarize Lakshmi R”. I can also show today's schedule or pending dues.";

  const cs = latestCaseSheet(db, p.id);
  const alerts = patientAlerts(db, p.id);
  const plan = activePlan(db, p.id);
  const prog = planProgress(plan);
  const wf = workflow(db, p.id);
  const procName = (id: string) => db.procedures.find((x) => x.id === id)?.name;

  if (/pending|next|what'?s left/.test(s)) {
    const pend = STAGES.filter((st) => wf[st.key] !== "done").map((st) => `• ${st.label}: ${wf[st.key] === "progress" ? "in progress" : "pending"}`);
    const items = plan?.items.filter((i) => i.status !== "Completed").map((i) => `• ${procName(i.procedureId)}${i.tooth ? ` (${i.tooth})` : ""} — ${i.status}`) ?? [];
    return `${p.name} (${p.opNumber}) — what's pending:\n${pend.join("\n") || "• All six workflow stages are done."}${items.length ? `\n\nTreatment items left:\n${items.join("\n")}` : ""}`;
  }
  if (/estimate/.test(s)) {
    if (!plan) return `${p.name} has no Treatment Plan yet, so there is nothing to estimate.`;
    const lines = plan.items.map((i) => {
      const pr = db.procedures.find((x) => x.id === i.procedureId)!;
      return { name: `${pr.name}${i.tooth ? ` (${i.tooth})` : ""}`, price: pr.price };
    });
    return `Draft estimate for ${p.name} from ${plan.label}:\n${lines.map((l) => `• ${l.name} — ${money(l.price)}`).join("\n")}\nTotal: ${money(lines.reduce((a, l) => a + l.price, 0))}\nOpen Cost Estimation to generate it with one click.`;
  }
  if (/prescription|rx|medicine/.test(s)) {
    if (role !== "doctor") return "Prescriptions are visible to the doctor only.";
    const dx = cs?.diagnoses.map((d) => d.text).join(", ") || "no diagnosis";
    const allergy = cs?.medical.allergies;
    const tpl = /extraction|impacted/i.test(dx) ? "Post-Extraction" : /pulpitis|rct|abscess/i.test(dx) ? (/abscess/i.test(dx) ? "Pain & Swelling" : "Post-RCT") : /gingivitis|periodontitis/i.test(dx) ? "Gum Infection" : "Pain & Swelling";
    return `Suggested template for ${p.name} (${dx}): “${tpl}”.${allergy ? `\nAllergy on record: ${allergy} — the prescription screen will warn about conflicting medicines.` : ""}${alerts.length ? `\nAlerts: ${alerts.map((a) => a.label).join(", ")}.` : ""}\nThis is a suggestion only; the doctor decides.`;
  }
  // Summary
  const lines = [`${p.name} · ${p.opNumber} · ${p.age} y ${p.gender} · ${p.occupation || "—"}`];
  lines.push(`Alerts: ${alerts.length ? alerts.map((a) => a.label).join(", ") : "none"}`);
  if (role === "doctor" && cs) {
    lines.push(`Chief Complaint: ${cs.dental.chiefComplaint || "—"}`);
    lines.push(`Examination: ${examSummary(cs.exam)}`);
    lines.push(`Diagnosis: ${cs.diagnoses.map((d) => `${d.text}${d.teeth.length ? ` (${d.teeth.join(", ")})` : ""}`).join("; ") || "—"}`);
  }
  if (plan) lines.push(`Treatment Plan (${plan.label}): ${prog.completed}/${prog.total} completed, ${prog.inProgress} in progress`);
  const bal = db.invoices.filter((i) => i.patientId === p.id && !i.cancelled).reduce((a, i) => a + invoiceTotals(i).balance, 0);
  lines.push(`Balance due: ${money(bal)}`);
  return lines.join("\n");
}
