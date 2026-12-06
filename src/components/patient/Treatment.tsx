import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Calculator, CalendarPlus, Copy, FileSignature, ListChecks, NotebookPen, Plus, Trash2, Wand2, CheckCircle2 } from "lucide-react";
import { getDb, mutate, toast, useDb, useSession } from "@/lib/store";
import { activePlan, estimateTotals, latestCaseSheet, nextFreeSlot, planProgress } from "@/lib/clinic";
import type { DB, Phase, TreatmentItem, TreatmentPlan, TreatmentStatus } from "@/lib/types";
import { Button, Chip, EmptyState, Field, Input, Modal, Select, Table, Textarea } from "@/components/ui";
import { ProgressRow } from "@/components/signature";
import { BookingModal, type BookingDefaults } from "./Booking";
import { ConsentModal } from "./Consent";
import { addDays, cn, fmtDate, money, todayISO, uid } from "@/lib/utils";
import { createEstimateFromPlan } from "./Estimates";

const DX_TO_PROC: [RegExp, string][] = [
  [/irreversible pulpitis|periapical abscess|apical periodontitis/i, "RCT"],
  [/reversible pulpitis|hypersensitivity|attrition|abrasion/i, "GIC Filling"],
  [/caries|fractured/i, "Composite Filling"],
  [/gingivitis|periodontitis|stain|calculus/i, "Scaling & Polishing"],
  [/impacted/i, "Surgical / Impaction Extraction"],
  [/completely edentulous/i, "Complete Denture"],
  [/partially edentulous/i, "Implant"],
  [/malocclusion/i, "Braces"],
];

function planTotal(db: DB, plan: TreatmentPlan) {
  return plan.items.reduce((a, it) => a + (db.procedures.find((p) => p.id === it.procedureId)?.price ?? 0), 0);
}

export function TreatmentPlanPanel({ patientId }: { patientId: string }) {
  const { role } = useSession();
  const ro = role !== "doctor";
  const nav = useNavigate();
  const db = useDb((d) => d);
  const plans = db.plans.filter((p) => p.patientId === patientId && !p.deletedAt);
  const procedures = db.procedures;
  const modules = db.settings.modules;
  const active = activePlan(db, patientId);
  const [viewId, setViewId] = useState<string | null>(null);
  const plan = plans.find((p) => p.id === viewId) || active;
  const [draft, setDraft] = useState({ tooth: "", procedureId: procedures[4]?.id ?? "", phase: "Phase 1" as Phase, notes: "" });
  const [sessionFor, setSessionFor] = useState<TreatmentItem | null>(null);
  const [booking, setBooking] = useState<BookingDefaults | null>(null);
  const [consent, setConsent] = useState<{ name: string; extra: string } | null>(null);

  const proc = (id: string) => procedures.find((p) => p.id === id);
  const updPlan = (fn: (p: TreatmentPlan) => void, detail: string) =>
    mutate((d) => {
      const p = d.plans.find((x) => x.id === plan!.id);
      if (p) {
        fn(p);
        p.updatedAt = new Date().toISOString();
      }
    }, { action: "update", entity: "Treatment Plan", detail, patientId });

  const createPlan = (fromDiagnosis: boolean) => {
    const cs = latestCaseSheet(getDb(), patientId);
    const items: TreatmentItem[] = [];
    if (fromDiagnosis && cs) {
      for (const dx of cs.diagnoses) {
        const m = DX_TO_PROC.find(([re]) => re.test(dx.text));
        if (!m) continue;
        const pr = procedures.find((p) => p.name === m[1])!;
        const teeth = dx.teeth.length && !["Scaling & Polishing", "Braces", "Complete Denture"].includes(pr.name) ? dx.teeth : [null];
        for (const t of teeth) items.push({ id: uid(), tooth: t, procedureId: pr.id, phase: /abscess|irreversible/i.test(dx.text) ? "Urgent" : "Phase 1", sessions: pr.sessions, notes: `From diagnosis: ${dx.text}`, status: "Planned", log: [] });
        if (pr.name === "RCT") for (const t of dx.teeth) items.push({ id: uid(), tooth: t, procedureId: procedures.find((p) => p.name === "Crown — PFM")!.id, phase: "Phase 1", sessions: 2, notes: "Crown after RCT", status: "Planned", log: [] });
      }
    }
    mutate((d) => {
      const now = new Date().toISOString();
      d.plans.forEach((p) => p.patientId === patientId && (p.selected = false));
      d.plans.push({ id: uid(), createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, patientId, label: plans.length ? `Plan ${String.fromCharCode(65 + plans.length)}` : "Plan A", selected: true, items });
    }, { action: "create", entity: "Treatment Plan", detail: fromDiagnosis ? `Plan built from diagnosis (${items.length} items)` : "Empty plan created", patientId });
    setViewId(null);
    toast(fromDiagnosis ? `Treatment Plan built from the diagnosis — ${items.length} items` : "Treatment Plan created");
  };
  const clonePlan = () => {
    if (!plan) return;
    mutate((d) => {
      const now = new Date().toISOString();
      d.plans.push({ ...structuredClone(plan), id: uid(), createdAt: now, updatedAt: now, label: `Plan ${String.fromCharCode(65 + plans.length)}`, selected: false, items: plan.items.map((i) => ({ ...i, id: uid(), log: [] })) });
    }, { action: "create", entity: "Treatment Plan", detail: `Alternative plan created from ${plan.label}`, patientId });
    toast("Alternative plan created — edit it and compare side by side");
  };

  const setStatus = (it: TreatmentItem, status: TreatmentStatus) => {
    updPlan((p) => {
      const x = p.items.find((i) => i.id === it.id)!;
      x.status = status;
    }, `${proc(it.procedureId)?.name}${it.tooth ? ` (${it.tooth})` : ""} → ${status}`);
    const pr = proc(it.procedureId);
    // Auto-suggest the next session for multi-visit procedures
    if (pr?.multiVisit && status === "In Progress") {
      const d = getDb();
      const s = nextFreeSlot(d, addDays(todayISO(), 7), 45, d.settings);
      if (s) setBooking({ patientId, date: s.date, time: s.time, duration: 45, purpose: `${pr.name} — next session${it.tooth ? ` (${it.tooth})` : ""}`, treatmentItemId: it.id });
    }
  };

  if (!plans.length)
    return (
      <EmptyState
        icon={ListChecks}
        title="No Treatment Plan yet"
        text="Build it from the Provisional Diagnosis in one click, then refine."
        action={!ro && (
          <div className="flex gap-2">
            <Button icon={Wand2} onClick={() => createPlan(true)}>Build from diagnosis</Button>
            <Button variant="secondary" icon={Plus} onClick={() => createPlan(false)}>Empty plan</Button>
          </div>
        )}
      />
    );

  const prog = planProgress(plan);
  return (
    <div className="space-y-4">
      {plans.length > 1 && (
        <div className="grid gap-3 md:grid-cols-2">
          {plans.map((p) => {
            const pg = planProgress(p);
            return (
              <button key={p.id} onClick={() => setViewId(p.id)} className={cn("rounded-[16px] border p-4 text-left transition-colors", plan?.id === p.id ? "border-primary bg-primary-soft/50" : "border-line hover:border-primary/40")}>
                <div className="flex items-center justify-between">
                  <span className="text-[15px] font-semibold">{p.label}</span>
                  {p.selected ? <Chip tone="teal" icon={CheckCircle2}>Selected plan</Chip> : <Chip>Alternative</Chip>}
                </div>
                <p className="tnum mt-2 text-[22px] font-semibold">{money(planTotal(db, p))}</p>
                <p className="mt-1 text-[12.5px] text-muted">{p.items.map((i) => `${proc(i.procedureId)?.name}${i.tooth ? ` ${i.tooth}` : ""}`).join(" · ")}</p>
                <p className="mt-1 text-[12px] text-muted">{pg.completed}/{pg.total} completed</p>
              </button>
            );
          })}
        </div>
      )}
      {plan && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h3 className="text-[16px] font-semibold">{plan.label}</h3>
            {plan.selected && <Chip tone="teal">Selected</Chip>}
            <div className="min-w-[240px] flex-1"><ProgressRow name="Overall progress" pct={prog.pct} count={`${prog.completed}/${prog.total}`} /></div>
            {!ro && (
              <div className="flex flex-wrap gap-2">
                {!plan.selected && <Button variant="secondary" size="sm" onClick={() => mutate((d) => d.plans.forEach((p) => p.patientId === patientId && (p.selected = p.id === plan.id)), { action: "update", entity: "Treatment Plan", detail: `${plan.label} selected`, patientId })}>Use this plan</Button>}
                <Button variant="secondary" size="sm" icon={Copy} onClick={clonePlan}>Alternative plan</Button>
                <Button size="sm" icon={Calculator} disabled={!plan.items.length} onClick={() => { createEstimateFromPlan(patientId, plan.id); toast("Cost Estimation generated from the Treatment Plan"); nav(`/patients/${patientId}?tab=cost-estimation`); }}>Generate Cost Estimation</Button>
              </div>
            )}
          </div>
          <Table head={["Tooth No.", "Procedure", "Phase", "Sessions", "Notes", "Status", ""]}>
            {plan.items.map((it) => {
              const pr = proc(it.procedureId);
              return (
                <tr key={it.id}>
                  <td className="tnum font-semibold">{it.tooth ?? "—"}</td>
                  <td>
                    <p className="font-semibold">{pr?.name}</p>
                    <p className="text-[12px] text-muted tnum">{money(pr?.price ?? 0)}</p>
                  </td>
                  <td>{ro ? <Chip tone={it.phase === "Urgent" ? "red" : it.phase === "Optional" ? "neutral" : "blue"}>{it.phase}</Chip> : <Select aria-label="Phase" className="h-9 w-[120px] text-[13px]" value={it.phase} onChange={(e) => updPlan((p) => (p.items.find((i) => i.id === it.id)!.phase = e.target.value as Phase), `Phase changed to ${e.target.value}`)} options={["Urgent", "Phase 1", "Phase 2", "Optional"]} />}</td>
                  <td className="tnum">{it.log.length}/{it.sessions}</td>
                  <td className="max-w-[220px] text-[12.5px] text-muted">{it.notes || "—"}{it.log.length > 0 && <p className="mt-0.5 text-fg">Last: {it.log[it.log.length - 1].done} ({fmtDate(it.log[it.log.length - 1].date)})</p>}</td>
                  <td>
                    {ro ? (
                      <Chip tone={it.status === "Completed" ? "green" : it.status === "In Progress" ? "teal" : "neutral"}>{it.status}</Chip>
                    ) : (
                      <Select aria-label="Status" className={cn("h-9 w-[136px] text-[13px] font-semibold", it.status === "Completed" && "text-up", it.status === "In Progress" && "text-primary")} value={it.status} onChange={(e) => setStatus(it, e.target.value as TreatmentStatus)} options={["Planned", "In Progress", "Completed"]} />
                    )}
                  </td>
                  <td>
                    <div className="flex justify-end gap-1">
                      {!ro && modules.sessionNotes && <Button size="sm" variant="ghost" icon={NotebookPen} aria-label="Treatment done notes" title="Treatment done notes" onClick={() => setSessionFor(it)} />}
                      {modules.consent && pr?.consent && <Button size="sm" variant="ghost" icon={FileSignature} aria-label="Consent" title="Procedure consent" onClick={() => setConsent({ name: pr.consent!, extra: `${pr.name}${it.tooth ? ` (${it.tooth})` : ""}` })} />}
                      <Button size="sm" variant="ghost" icon={CalendarPlus} aria-label="Book session" title="Book session" onClick={() => setBooking({ patientId, purpose: `${pr?.name}${it.tooth ? ` (${it.tooth})` : ""}`, treatmentItemId: it.id, duration: pr?.multiVisit ? 45 : 30 })} />
                      {!ro && it.status === "Planned" && <Button size="sm" variant="ghost" icon={Trash2} aria-label="Remove item" onClick={() => updPlan((p) => (p.items = p.items.filter((i) => i.id !== it.id)), `Removed ${pr?.name}`)} />}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!plan.items.length && <tr><td colSpan={7} className="py-6 text-center text-muted">No line items yet.</td></tr>}
          </Table>
          {!ro && (
            <div className="grid gap-2 rounded-[16px] border border-dashed border-line p-3 sm:grid-cols-[100px_1.4fr_130px_1fr_auto]">
              <Input aria-label="Tooth number" placeholder="Tooth" inputMode="numeric" value={draft.tooth} onChange={(e) => setDraft({ ...draft, tooth: e.target.value.replace(/\D/g, "").slice(0, 2) })} />
              <Select aria-label="Procedure" value={draft.procedureId} onChange={(e) => setDraft({ ...draft, procedureId: e.target.value })} options={procedures.map((p) => ({ value: p.id, label: `${p.name} — ₹${p.price.toLocaleString("en-IN")}` }))} />
              <Select aria-label="Phase" value={draft.phase} onChange={(e) => setDraft({ ...draft, phase: e.target.value as Phase })} options={["Urgent", "Phase 1", "Phase 2", "Optional"]} />
              <Input aria-label="Notes" placeholder="Notes" value={draft.notes} onChange={(e) => setDraft({ ...draft, notes: e.target.value })} />
              <Button
                icon={Plus}
                onClick={() => {
                  const pr = proc(draft.procedureId)!;
                  updPlan((p) => p.items.push({ id: uid(), tooth: draft.tooth ? Number(draft.tooth) : null, procedureId: pr.id, phase: draft.phase, sessions: pr.sessions, notes: draft.notes, status: "Planned", log: [] }), `Added ${pr.name}${draft.tooth ? ` (${draft.tooth})` : ""}`);
                  setDraft({ ...draft, tooth: "", notes: "" });
                }}
              >
                Add
              </Button>
            </div>
          )}
        </>
      )}
      {!ro && plans.length > 0 && <Button variant="ghost" size="sm" icon={Wand2} onClick={() => createPlan(true)}>Rebuild a new plan from the latest diagnosis</Button>}

      <SessionModal item={sessionFor} onClose={() => setSessionFor(null)} onSave={(s) => {
        if (!sessionFor) return;
        const pr = proc(sessionFor.procedureId);
        updPlan((p) => {
          const x = p.items.find((i) => i.id === sessionFor.id)!;
          x.log.push(s);
          if (x.status === "Planned") x.status = "In Progress";
        }, `Treatment done: ${s.done}`);
        toast("Session notes saved");
        setSessionFor(null);
        if (pr?.multiVisit && s.nextStep) {
          const d = getDb();
          const slot = nextFreeSlot(d, addDays(todayISO(), 7), 45, d.settings);
          if (slot) setBooking({ patientId, date: slot.date, time: slot.time, duration: 45, purpose: `${pr.name} — ${s.nextStep}${sessionFor.tooth ? ` (${sessionFor.tooth})` : ""}`, treatmentItemId: sessionFor.id });
        }
      }} />
      <BookingModal open={!!booking} onClose={() => setBooking(null)} defaults={booking ?? undefined} />
      {consent && <ConsentModal open onClose={() => setConsent(null)} patientId={patientId} templateName={consent.name} extra={consent.extra} />}
    </div>
  );
}

function SessionModal({ item, onClose, onSave }: { item: TreatmentItem | null; onClose: () => void; onSave: (s: TreatmentItem["log"][number]) => void }) {
  const procedures = useDb((d) => d.procedures);
  const [s, setS] = useState({ date: todayISO(), done: "", la: "", materials: "", notes: "", nextStep: "" });
  const pr = item ? procedures.find((p) => p.id === item.procedureId) : undefined;
  return (
    <Modal
      open={!!item}
      onClose={onClose}
      title="Treatment done — session notes"
      subtitle={pr ? `${pr.name}${item?.tooth ? ` · Tooth ${item.tooth}` : ""} · session ${(item?.log.length ?? 0) + 1} of ${item?.sessions}` : ""}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!s.done.trim()} onClick={() => { onSave({ id: uid(), ...s }); setS({ date: todayISO(), done: "", la: "", materials: "", notes: "", nextStep: "" }); }}>Save session</Button></>}
    >
      {item && item.log.length > 0 && (
        <ul className="mb-4 space-y-1.5 rounded-[12px] bg-subtle p-3 text-[12.5px]">
          {item.log.map((l) => <li key={l.id}><span className="font-semibold">{fmtDate(l.date)}</span> — {l.done}{l.nextStep ? ` · Next: ${l.nextStep}` : ""}</li>)}
        </ul>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Date"><Input type="date" value={s.date} onChange={(e) => setS({ ...s, date: e.target.value })} /></Field>
        <Field label="Local anaesthesia"><Input list="la" value={s.la} onChange={(e) => setS({ ...s, la: e.target.value })} placeholder="e.g. 2% Lignocaine 1:80,000, 1.8 ml" /></Field>
        <datalist id="la"><option value="None" /><option value="2% Lignocaine with adrenaline 1:80,000, 1.8 ml" /><option value="4% Articaine 1:100,000, 1.7 ml" /><option value="Topical benzocaine" /></datalist>
        <Field label="Procedure done" required className="sm:col-span-2"><Input value={s.done} onChange={(e) => setS({ ...s, done: e.target.value })} placeholder="e.g. Access opening, BMP, Ca(OH)₂ dressing" /></Field>
        <Field label="Materials"><Input value={s.materials} onChange={(e) => setS({ ...s, materials: e.target.value })} placeholder="e.g. GP points, AH Plus sealer" /></Field>
        <Field label="Next step"><Input value={s.nextStep} onChange={(e) => setS({ ...s, nextStep: e.target.value })} placeholder="e.g. Obturation" /></Field>
        <Field label="Notes" className="sm:col-span-2"><Textarea className="min-h-[64px]" value={s.notes} onChange={(e) => setS({ ...s, notes: e.target.value })} /></Field>
      </div>
      {pr?.multiVisit && <p className="mt-3 text-[12.5px] text-muted">A next session will be suggested automatically when you enter a next step.</p>}
    </Modal>
  );
}

export { estimateTotals };
