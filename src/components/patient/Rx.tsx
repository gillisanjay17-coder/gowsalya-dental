import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, History, MessageCircle, Pill, Plus, Printer, Search, ShieldAlert, Trash2 } from "lucide-react";
import { getDb, mutate, toast, useDb } from "@/lib/store";
import { allergyConflict, latestCaseSheet, patientAlerts } from "@/lib/clinic";
import { rxQty } from "@/lib/seed";
import type { Prescription, RxItem } from "@/lib/types";
import { Button, Chip, EmptyState, Field, Input, Modal, Segmented, Textarea, Toggle } from "@/components/ui";
import { AlertBadges } from "@/components/signature";
import { addDays, cn, fmtDate, todayISO, uid, waLink } from "@/lib/utils";
import { PatientPicker } from "./Booking";

export const DOSAGES = ["1-0-1", "1-1-1", "0-0-1", "1-0-0", "0-1-0", "SOS"];
export const TAMIL = {
  dosage: "காலை – மதியம் – இரவு",
  "Before Food": "உணவுக்கு முன்",
  "After Food": "உணவுக்குப் பின்",
  SOS: "தேவைப்படும்போது மட்டும்",
  days: "நாட்கள்",
};

export function RxEditor({ open, onClose, patientId: pid, onSaved }: { open: boolean; onClose: () => void; patientId?: string | null; onSaved?: (id: string) => void }) {
  const db = useDb((d) => d);
  const [patientId, setPatientId] = useState<string | null>(pid ?? null);
  const [items, setItems] = useState<RxItem[]>([]);
  const [diagnosis, setDiagnosis] = useState("");
  const [advice, setAdvice] = useState("");
  const [review, setReview] = useState(addDays(todayISO(), 7));
  const [bilingual, setBilingual] = useState(true);
  const [q, setQ] = useState("");
  const [confirmOverride, setConfirmOverride] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPatientId(pid ?? null);
    setItems([]);
    setAdvice("");
    setReview(addDays(todayISO(), 7));
    setQ("");
  }, [open, pid]);
  useEffect(() => {
    if (!patientId) return;
    const cs = latestCaseSheet(getDb(), patientId);
    setDiagnosis(cs?.diagnoses.map((d) => `${d.text}${d.teeth.length ? ` (${d.teeth.join(", ")})` : ""}`).join("; ") ?? "");
  }, [patientId]);

  const cs = patientId ? latestCaseSheet(db, patientId) : undefined;
  const allergies = cs?.medical.allergies ?? "";
  const alerts = patientId ? patientAlerts(db, patientId) : [];
  const prev = patientId ? db.prescriptions.filter((r) => r.patientId === patientId && !r.deletedAt).sort((a, b) => b.date.localeCompare(a.date))[0] : undefined;
  const results = useMemo(() => {
    const s = q.toLowerCase();
    return db.medicines.filter((m) => !s || m.name.toLowerCase().includes(s) || m.generic.toLowerCase().includes(s) || m.category.toLowerCase().includes(s)).slice(0, 8);
  }, [q, db.medicines]);

  const addMed = (medicineId: string, over?: Partial<RxItem>) => {
    const m = db.medicines.find((x) => x.id === medicineId);
    if (!m) return;
    const dosage = over?.dosage ?? m.defaultDosage;
    const days = over?.days ?? m.defaultDays;
    setItems((cur) => [...cur, { id: uid(), medicineId: m.id, name: m.name, strength: m.strength, form: m.form, dosage, timing: over?.timing ?? m.defaultTiming, days, qty: rxQty(dosage, days, m.form), instructions: over?.instructions ?? "" }]);
  };
  const upd = (i: number, patch: Partial<RxItem>) =>
    setItems((cur) => cur.map((it, j) => {
      if (j !== i) return it;
      const n = { ...it, ...patch };
      if (patch.dosage !== undefined || patch.days !== undefined) n.qty = rxQty(n.dosage, n.days, n.form);
      return n;
    }));
  const conflicts = items.map((it) => {
    const m = db.medicines.find((x) => x.id === it.medicineId);
    return m ? allergyConflict(allergies, m) : null;
  });
  const pregnant = cs?.medical.pregnancy === "Pregnant";
  const nsaidCardiac = (cs?.medical.conditions.cardiovascular.yes || cs?.medical.conditions.bp.yes) && items.some((it) => db.medicines.find((m) => m.id === it.medicineId)?.allergyTags.includes("nsaid"));

  const doSave = () => {
    if (!patientId || !items.length) return;
    let id = "";
    mutate((d) => {
      const now = new Date().toISOString();
      id = uid();
      const rx: Prescription = { id, createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, patientId, date: todayISO(), diagnosis, items, advice, reviewDate: review, bilingual };
      d.prescriptions.push(rx);
      for (const it of items) {
        const m = d.medicines.find((x) => x.id === it.medicineId);
        if (m && m.stock != null && (m.form === "Tablet" || m.form === "Capsule")) m.stock = Math.max(0, m.stock - it.qty);
      }
    }, { action: "create", entity: "Prescription", detail: `${items.map((i) => i.name).join(", ")}${conflicts.some(Boolean) ? " — saved despite allergy warning" : ""}`, patientId });
    toast("Prescription saved");
    setConfirmOverride(false);
    onSaved?.(id);
    onClose();
  };
  const save = () => (conflicts.some(Boolean) ? setConfirmOverride(true) : doSave());

  return (
    <Modal open={open} onClose={onClose} title="Medicine (Tablet) — new prescription" subtitle="Pick from the Medicine Master · quantity is calculated automatically" width={980} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={Pill} disabled={!patientId || !items.length} onClick={save}>Save prescription</Button></>}>
      <div className="space-y-4">
        <Field label="Patient" required><PatientPicker value={patientId} onChange={setPatientId} allowQuickAdd={false} /></Field>
        {patientId && (
          <div className={cn("rounded-[14px] border p-3", alerts.length ? "border-down/30 bg-down-bg/50" : "border-line bg-subtle")}>
            <p className="mb-2 flex items-center gap-2 text-[13px] font-semibold"><ShieldAlert className="h-4 w-4 text-down" /> Check before prescribing</p>
            <AlertBadges alerts={alerts} />
            {pregnant && <p className="mt-2 text-[12.5px] font-semibold text-warn">Pregnant — prefer Paracetamol; avoid NSAIDs, tetracyclines and metronidazole in the first trimester.</p>}
          </div>
        )}
        {patientId && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12.5px] font-semibold text-muted">Quick templates:</span>
            {db.rxTemplates.map((t) => (
              <Button key={t.id} size="sm" variant="soft" onClick={() => { t.items.forEach((ti) => addMed(ti.medicineId, ti)); setAdvice(t.advice); }}>{t.name}</Button>
            ))}
            {prev && <Button size="sm" variant="secondary" icon={History} onClick={() => { prev.items.forEach((pi) => addMed(pi.medicineId, pi)); setAdvice(prev.advice); }}>Repeat previous Rx ({fmtDate(prev.date)})</Button>}
          </div>
        )}
        <div className="grid gap-4 lg:grid-cols-[280px_1fr]">
          <div>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
              <Input className="pl-9" placeholder="Search medicine" aria-label="Search medicine" value={q} onChange={(e) => setQ(e.target.value)} />
            </div>
            <ul className="mt-2 max-h-[320px] overflow-y-auto rounded-[12px] border border-line">
              {results.map((m) => {
                const c = allergyConflict(allergies, m);
                return (
                  <li key={m.id}>
                    <button onClick={() => addMed(m.id)} className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-subtle">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold">{m.name} <span className="font-normal text-muted">{m.strength}</span></span>
                        <span className="block truncate text-[12px] text-muted">{m.generic} · {m.category}</span>
                      </span>
                      {c ? <AlertTriangle className="h-4 w-4 shrink-0 text-down" aria-label="Allergy conflict" /> : <Plus className="h-4 w-4 shrink-0 text-primary" />}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="space-y-2">
            {!items.length && <EmptyState icon={Pill} title="No medicines added" text="Pick a template or search the Medicine Master." />}
            {items.map((it, i) => (
              <div key={it.id} className={cn("rounded-[14px] border p-3", conflicts[i] ? "border-down bg-down-bg/40" : "border-line")}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-[14px] font-semibold">{it.name} <span className="font-normal text-muted">{it.strength} · {it.form}</span></p>
                    {conflicts[i] && <p className="mt-1 flex items-center gap-1 text-[12.5px] font-semibold text-down" role="alert"><AlertTriangle className="h-4 w-4" />{conflicts[i]}</p>}
                  </div>
                  <Button size="sm" variant="ghost" icon={Trash2} aria-label={`Remove ${it.name}`} onClick={() => setItems((c) => c.filter((_, j) => j !== i))} />
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto_90px_90px]">
                  <div className="flex flex-wrap gap-1">
                    {DOSAGES.map((d) => (
                      <button key={d} type="button" aria-pressed={it.dosage === d} onClick={() => upd(i, { dosage: d })} className={cn("h-9 rounded-[10px] border px-2.5 text-[12.5px] font-semibold tnum", it.dosage === d ? "border-primary bg-primary text-white" : "border-line hover:border-primary/40")}>{d}</button>
                    ))}
                  </div>
                  <Segmented size="sm" label="Food" value={it.timing === "Before Food" ? "Before" : it.timing === "After Food" ? "After" : "—"} onChange={(v) => upd(i, { timing: v === "Before" ? "Before Food" : v === "After" ? "After Food" : "—" })} options={["Before", "After", "—"]} />
                  <label className="text-[11.5px] font-semibold text-muted">Days<Input className="h-9 tnum" type="number" min={1} value={it.days} onChange={(e) => upd(i, { days: Math.max(1, Number(e.target.value)) })} /></label>
                  <label className="text-[11.5px] font-semibold text-muted">Qty (auto)<Input className="h-9 tnum" type="number" min={1} value={it.qty} onChange={(e) => upd(i, { qty: Number(e.target.value) })} /></label>
                </div>
                <Input className="mt-2 h-9" placeholder="Instructions (e.g. complete the course)" aria-label="Instructions" value={it.instructions} onChange={(e) => upd(i, { instructions: e.target.value })} />
              </div>
            ))}
            {nsaidCardiac && <p className="flex items-center gap-1.5 rounded-[12px] bg-warn-bg px-3 py-2 text-[12.5px] font-semibold text-warn"><AlertTriangle className="h-4 w-4" /> NSAIDs with BP / cardiac history — prefer the shortest course or Paracetamol.</p>}
          </div>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field label="Diagnosis"><Input value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} /></Field>
          <Field label="Review date"><Input type="date" value={review} onChange={(e) => setReview(e.target.value)} /></Field>
          <Field label="Advice" className="md:col-span-2"><Textarea value={advice} onChange={(e) => setAdvice(e.target.value)} placeholder="e.g. post-extraction instructions" /></Field>
        </div>
        <label className="flex items-center gap-3 text-[13.5px] font-semibold"><Toggle label="Tamil + English labels" checked={bilingual} onChange={setBilingual} /> Print Tamil + English instruction labels <span className="font-tamil font-normal text-muted">({TAMIL["After Food"]})</span></label>
      </div>
      <Modal open={confirmOverride} onClose={() => setConfirmOverride(false)} title="Allergy warning" width={520} footer={<><Button variant="secondary" onClick={() => setConfirmOverride(false)}>Go back and change</Button><Button variant="danger" onClick={doSave}>Save anyway</Button></>}>
        <ul className="space-y-2 text-[13.5px]">{conflicts.filter(Boolean).map((c, i) => <li key={i} className="flex gap-2 font-semibold text-down"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{c}</li>)}</ul>
        <p className="mt-3 text-[13px] text-muted">Saving anyway is recorded in the audit log.</p>
      </Modal>
    </Modal>
  );
}

export function RxPanel({ patientId }: { patientId: string }) {
  const db = useDb((d) => d);
  const patient = db.patients.find((p) => p.id === patientId)!;
  const list = db.prescriptions.filter((r) => r.patientId === patientId && !r.deletedAt).sort((a, b) => b.date.localeCompare(a.date));
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <AlertBadges alerts={patientAlerts(db, patientId)} />
        <Button icon={Plus} onClick={() => setOpen(true)}>New prescription</Button>
      </div>
      {!list.length ? (
        <EmptyState icon={Pill} title="No prescriptions yet" action={<Button size="sm" onClick={() => setOpen(true)}>Prescribe</Button>} />
      ) : (
        list.map((rx) => (
          <div key={rx.id} className="rounded-[16px] border border-line p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[14.5px] font-semibold">{fmtDate(rx.date)}</p>
              <span className="text-[12.5px] text-muted">{rx.diagnosis || "—"}</span>
              <div className="ml-auto flex gap-2">
                <Link to={`/print/prescription/${rx.id}`} target="_blank"><Button size="sm" variant="secondary" icon={Printer}>Print</Button></Link>
                <a target="_blank" rel="noreferrer" href={waLink(patient.phone, `Prescription from Gowsalya Dental Care for ${patient.name} (${patient.opNumber}):\n${rx.items.map((i) => `• ${i.name} ${i.strength} — ${i.dosage}, ${i.timing}, ${i.days} days`).join("\n")}\nReview: ${fmtDate(rx.reviewDate)}\n${location.origin}${location.pathname}#/print/prescription/${rx.id}`)}><Button size="sm" variant="secondary" icon={MessageCircle}>WhatsApp</Button></a>
              </div>
            </div>
            <ul className="mt-3 grid gap-2 md:grid-cols-2">
              {rx.items.map((it) => (
                <li key={it.id} className="flex items-center gap-3 rounded-[12px] bg-subtle px-3 py-2">
                  <Pill className="h-4 w-4 text-primary" />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold">{it.name} {it.strength}</span><span className="block text-[12px] text-muted">{it.timing} · {it.days} days · Qty {it.qty}</span></span>
                  <Chip tone="teal" className="tnum">{it.dosage}</Chip>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-[12.5px] text-muted">Review on {fmtDate(rx.reviewDate)}</p>
          </div>
        ))
      )}
      <RxEditor open={open} onClose={() => setOpen(false)} patientId={patientId} />
    </div>
  );
}
