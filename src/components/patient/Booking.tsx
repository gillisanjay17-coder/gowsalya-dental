import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, CalendarPlus, Search, UserPlus, Wand2, CheckCircle2 } from "lucide-react";
import { getDb, mutate, nextNumber, toast, useDb } from "@/lib/store";
import { activePlan, nextFreeSlot, patientAlerts, searchPatients, slotProblem } from "@/lib/clinic";
import type { Appointment, Patient } from "@/lib/types";
import { Avatar, Button, Chip, Field, Input, Modal, Segmented, Select, Textarea } from "@/components/ui";
import { AlertBadges } from "@/components/signature";
import { cn, fmtDate, fmtTime, nowTimeHM, todayISO, uid } from "@/lib/utils";
import { newCaseSheet } from "@/pages/CaseSheet";

/** Search a patient by OP Number / name / phone, or quick-add a new one. */
export function PatientPicker({ value, onChange, allowQuickAdd = true }: { value: string | null; onChange: (id: string | null) => void; allowQuickAdd?: boolean }) {
  const [q, setQ] = useState("");
  const db = useDb((d) => d);
  const sel = db.patients.find((p) => p.id === value);
  const results = useMemo(() => (q ? searchPatients(db, q) : db.patients.slice(-5).reverse()), [q, db]);
  const [quick, setQuick] = useState(false);
  const [qa, setQa] = useState({ name: "", age: "", phone: "", gender: "Female" as Patient["gender"] });
  if (sel)
    return (
      <div className="flex items-center gap-3 rounded-[14px] border border-primary/40 bg-primary-soft/50 p-3">
        <Avatar name={sel.name} size={40} />
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">{sel.name}</p>
          <p className="tnum text-[12.5px] text-muted">{sel.opNumber} · {sel.phone} · {sel.age} y</p>
          <div className="mt-1"><AlertBadges alerts={patientAlerts(db, sel.id)} size="sm" max={3} /></div>
        </div>
        <Button variant="secondary" size="sm" onClick={() => onChange(null)}>Change</Button>
      </div>
    );
  if (quick) {
    const valid = qa.name.trim().length > 1 && /^[6-9]\d{9}$/.test(qa.phone) && Number(qa.age) >= 0 && qa.age !== "";
    return (
      <div className="rounded-[14px] border border-line p-3">
        <p className="mb-3 text-[13px] font-semibold">Quick-add patient <span className="font-normal text-muted">— complete the case sheet later</span></p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input placeholder="Name" aria-label="Name" value={qa.name} onChange={(e) => setQa({ ...qa, name: e.target.value })} />
          <Input placeholder="Phone (10 digits)" aria-label="Phone" inputMode="numeric" maxLength={10} value={qa.phone} onChange={(e) => setQa({ ...qa, phone: e.target.value.replace(/\D/g, "") })} />
          <Input placeholder="Age" aria-label="Age" type="number" value={qa.age} onChange={(e) => setQa({ ...qa, age: e.target.value })} />
          <Segmented label="Gender" value={qa.gender} onChange={(g) => setQa({ ...qa, gender: g })} options={["Male", "Female", "Other"]} />
        </div>
        <div className="mt-3 flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={() => setQuick(false)}>Cancel</Button>
          <Button
            size="sm"
            disabled={!valid}
            onClick={() => {
              let id = "";
              let op = "";
              mutate((d) => {
                const now = new Date().toISOString();
                id = uid();
                op = nextNumber(d, "op");
                d.patients.push({ id, createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, opNumber: op, name: qa.name.trim(), age: Number(qa.age), gender: qa.gender, occupation: "", maritalStatus: "Single", phone: qa.phone, address: { door: "", area: "", city: "", district: "", state: "Tamil Nadu", pin: "" }, registeredAt: todayISO(), consentToStore: true });
                const vid = uid();
                d.visits.push({ id: vid, createdAt: now, updatedAt: now, createdBy: "", patientId: id, visitNo: 1, date: todayISO() });
                const cs = newCaseSheet(id, vid);
                cs.steps[1] = false;
                d.caseSheets.push(cs);
              }, { action: "create", entity: "Patient", detail: `Quick-added ${qa.name}` });
              toast(`Registered · OP Number ${op}`);
              onChange(id);
            }}
          >
            Register & select
          </Button>
        </div>
      </div>
    );
  }
  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
        <Input autoFocus className="pl-9" placeholder="Search by OP Number, name or phone" aria-label="Search patient" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ul className="mt-2 max-h-56 overflow-y-auto rounded-[12px] border border-line">
        {results.map((p) => (
          <li key={p.id}>
            <button onClick={() => onChange(p.id)} className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-subtle">
              <Avatar name={p.name} size={32} />
              <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold">{p.name}</span><span className="tnum block text-[12px] text-muted">{p.opNumber} · {p.phone}</span></span>
            </button>
          </li>
        ))}
        {!results.length && <li className="px-3 py-3 text-[13px] text-muted">No match.</li>}
      </ul>
      {allowQuickAdd && <Button variant="ghost" size="sm" icon={UserPlus} className="mt-2" onClick={() => setQuick(true)}>Quick-add new patient</Button>}
    </div>
  );
}

export interface BookingDefaults {
  patientId?: string | null;
  date?: string;
  time?: string;
  duration?: number;
  purpose?: string;
  treatmentItemId?: string | null;
  walkIn?: boolean;
  editId?: string;
}

/** Appointment Booking modal — enforces working hours, lunch, Sundays/holidays and no double-booking. */
export function BookingModal({ open, onClose, defaults }: { open: boolean; onClose: () => void; defaults?: BookingDefaults }) {
  const settings = useDb((d) => d.settings);
  const editing = useDb((d) => (defaults?.editId ? d.appointments.find((a) => a.id === defaults.editId) : undefined));
  const [patientId, setPatientId] = useState<string | null>(null);
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState("10:00");
  const [duration, setDuration] = useState(30);
  const [purpose, setPurpose] = useState("");
  const [itemId, setItemId] = useState<string>("");
  const [notes, setNotes] = useState("");
  const [walkIn, setWalkIn] = useState(false);

  useEffect(() => {
    if (!open) return;
    const db = getDb();
    const d = defaults || {};
    setPatientId(editing?.patientId ?? d.patientId ?? null);
    setDuration(editing?.duration ?? d.duration ?? 30);
    setPurpose(editing?.purpose ?? d.purpose ?? "");
    setItemId(editing?.treatmentItemId ?? d.treatmentItemId ?? "");
    setNotes(editing?.notes ?? "");
    setWalkIn(d.walkIn ?? false);
    if (editing) {
      setDate(editing.date);
      setTime(editing.time);
    } else if (d.walkIn) {
      setDate(todayISO());
      const s = nextFreeSlot(db, todayISO(), d.duration ?? 30, db.settings, nowTimeHM());
      setTime(s?.date === todayISO() ? s.time : nowTimeHM().slice(0, 3) + "00");
    } else if (d.date && d.time) {
      setDate(d.date);
      setTime(d.time);
    } else {
      const s = nextFreeSlot(db, d.date ?? todayISO(), d.duration ?? 30, db.settings, d.date && d.date !== todayISO() ? undefined : nowTimeHM());
      setDate(s?.date ?? todayISO());
      setTime(s?.time ?? "10:00");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const db = useDb((d) => d);
  const problem = slotProblem(db, { id: editing?.id ?? "__new", date, time, duration }, settings);
  const walkInProblem = walkIn && problem && problem.startsWith("Double") ? null : problem; // walk-ins may queue
  const plan = patientId ? activePlan(db, patientId) : undefined;
  const items = plan?.items.filter((i) => i.status !== "Completed") ?? [];

  const suggest = () => {
    const s = nextFreeSlot(db, date, duration, settings, date === todayISO() ? nowTimeHM() : undefined);
    if (s) {
      setDate(s.date);
      setTime(s.time);
    }
  };

  const save = () => {
    if (!patientId || !purpose.trim() || (walkIn ? false : problem)) return;
    const p = db.patients.find((x) => x.id === patientId)!;
    mutate(
      (d) => {
        const now = new Date().toISOString();
        if (editing) {
          const a = d.appointments.find((x) => x.id === editing.id)!;
          const moved = a.date !== date || a.time !== time;
          Object.assign(a, { date, time, duration, purpose, treatmentItemId: itemId || null, notes, updatedAt: now });
          if (moved && a.status !== "Scheduled" && a.status !== "Confirmed") a.status = "Scheduled";
        } else {
          const token = walkIn ? Math.max(0, ...d.appointments.filter((a) => a.date === date).map((a) => a.token ?? 0)) + 1 : null;
          const a: Appointment = { id: uid(), createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, patientId, date, time, duration, purpose, treatmentItemId: itemId || null, notes, status: walkIn ? "Checked-in" : "Scheduled", token, walkIn };
          d.appointments.push(a);
        }
      },
      { action: editing ? "update" : "create", entity: "Appointment", detail: `${editing ? "Rescheduled" : walkIn ? "Walk-in token" : "Booked"} ${fmtDate(date)} ${fmtTime(time)} — ${purpose}`, patientId },
    );
    toast(walkIn ? `Walk-in added for ${p.name}` : `${editing ? "Rescheduled" : "Booked"}: ${p.name}, ${fmtDate(date)} at ${fmtTime(time)}`);
    onClose();
  };

  const purposes = ["Consultation", "Check-up", "Scaling & polishing", "Filling", "RCT session", "Extraction", "Crown preparation", "Crown cementation", "Denture try-in", "Braces adjustment", "Review", "X-ray"];
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? "Reschedule appointment" : walkIn ? "Walk-in token" : "Appointment Booking"}
      subtitle={walkIn ? "For patients without an appointment — a token number is issued" : "No double-booking · working hours and holidays from Settings"}
      width={720}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon={CalendarPlus} disabled={!patientId || !purpose.trim() || !!walkInProblem} onClick={save}>{editing ? "Save changes" : walkIn ? "Issue token" : "Book appointment"}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Patient" required>{editing ? <PatientPicker value={patientId} onChange={() => {}} allowQuickAdd={false} /> : <PatientPicker value={patientId} onChange={setPatientId} />}</Field>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Date" required><Input type="date" value={date} min={editing ? undefined : todayISO()} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Time" required><Input type="time" step={900} value={time} onChange={(e) => setTime(e.target.value)} /></Field>
          <Field label="Duration"><Segmented label="Duration" value={String(duration)} onChange={(v) => setDuration(Number(v))} options={["15", "30", "45", "60"].map((v) => ({ value: v, label: `${v}m` }))} size="sm" /></Field>
        </div>
        {problem ? (
          <div className={cn("flex flex-wrap items-center gap-2 rounded-[12px] px-3 py-2 text-[13px] font-semibold", walkIn && !walkInProblem ? "bg-warn-bg text-warn" : "bg-down-bg text-down")} role="alert">
            <AlertTriangle className="h-4 w-4" /> {problem} {walkIn && !walkInProblem && "Walk-in will wait in the queue."}
            {!walkIn && <Button size="sm" variant="secondary" icon={Wand2} className="ml-auto" onClick={suggest}>Next free slot</Button>}
          </div>
        ) : (
          <p className="flex items-center gap-2 text-[13px] font-semibold text-up"><CheckCircle2 className="h-4 w-4" /> {fmtDate(date)} at {fmtTime(time)} is free.</p>
        )}
        <Field label="Purpose / Procedure" required>
          <Input value={purpose} onChange={(e) => setPurpose(e.target.value)} list="purposes" placeholder="e.g. RCT session 2 (46)" />
          <datalist id="purposes">{purposes.map((p) => <option key={p} value={p} />)}</datalist>
        </Field>
        {items.length > 0 && (
          <Field label="Linked Treatment Plan item">
            <Select
              value={itemId}
              onChange={(e) => {
                setItemId(e.target.value);
                const it = items.find((i) => i.id === e.target.value);
                if (it && !purpose) {
                  const pr = db.procedures.find((x) => x.id === it.procedureId);
                  setPurpose(`${pr?.name}${it.tooth ? ` (${it.tooth})` : ""}`);
                }
              }}
              placeholder="— None —"
              options={items.map((i) => ({ value: i.id, label: `${db.procedures.find((x) => x.id === i.procedureId)?.name}${i.tooth ? ` · Tooth ${i.tooth}` : ""} · ${i.status}` }))}
            />
          </Field>
        )}
        <Field label="Notes"><Textarea className="min-h-[64px]" value={notes} onChange={(e) => setNotes(e.target.value)} /></Field>
        {patientId && <p className="text-[12.5px] text-muted">Reminder: WhatsApp/SMS hooks are in <Link to="/integrations" className="font-semibold text-primary underline">Integrations</Link>.</p>}
        {walkIn && <Chip tone="lavender">Token issued automatically on save</Chip>}
      </div>
    </Modal>
  );
}
