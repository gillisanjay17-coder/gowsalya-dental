import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  FlaskConical, Plus, BellRing, CalendarPlus, MessageCircle, Sparkles, CalendarDays, Wallet, Pill, UserRound, SendHorizonal, Mic, Smartphone, MessageSquare,
  CreditCard, Calendar, Star, CloudUpload, LifeBuoy, Keyboard, BookOpen, Mail, RotateCw, ZoomIn, ZoomOut, Move, RefreshCcw, ShieldCheck,
} from "lucide-react";
import { ModuleOff, PageHeader } from "@/components/layout/AppShell";
import { Button, Card, CardHeader, Chip, EmptyState, Field, Input, Modal, Segmented, Select, Table } from "@/components/ui";
import { IntegrationCard, Orb, PatientLine } from "@/components/signature";
import { BookingModal, PatientPicker, type BookingDefaults } from "@/components/patient/Booking";
import { ToothChart } from "@/components/dental/ToothChart";
import { mutate, toast, useDb, useSession } from "@/lib/store";
import { answer } from "@/lib/ai";
import { latestCaseSheet } from "@/lib/clinic";
import type { LabOrder, Recall } from "@/lib/types";
import { addDays, cn, fmtDate, money, todayISO, uid, waLink } from "@/lib/utils";

/* ---------------- Lab Work (Recommended) ---------------- */
export function LabWorkPage() {
  const db = useDb((d) => d);
  const [form, setForm] = useState<Partial<LabOrder> | null>(null);
  if (!db.settings.modules.labWork) return <ModuleOff name="Lab Work" />;
  const t = todayISO();
  const list = [...db.labOrders].filter((l) => !l.deletedAt).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const setStatus = (l: LabOrder, s: LabOrder["status"]) => mutate((d) => { d.labOrders.find((x) => x.id === l.id)!.status = s; }, { action: "update", entity: "Lab Work", detail: `${l.workType} → ${s}`, patientId: l.patientId });
  const save = () => {
    if (!form?.patientId || !form.workType || !form.lab) return;
    mutate((d) => {
      const now = new Date().toISOString();
      d.labOrders.push({ id: uid(), createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, patientId: form.patientId!, workType: form.workType!, tooth: form.tooth || "", shade: form.shade || "", lab: form.lab!, sentDate: form.sentDate || t, dueDate: form.dueDate || addDays(t, 7), status: "Sent", charge: Number(form.charge) || 0 });
    }, { action: "create", entity: "Lab Work", detail: `${form.workType} sent to ${form.lab}`, patientId: form.patientId });
    toast("Lab order added");
    setForm(null);
  };
  return (
    <div>
      <PageHeader crumbs={[{ label: "Clinic" }, { label: "Lab Work" }]} title={<span className="flex items-center gap-3">Lab Work <Chip>Recommended</Chip></span>} subtitle="Crowns, bridges, dentures and aligners sent to outside dental labs · Sent → Received → Fitted" actions={<Button icon={Plus} onClick={() => setForm({ sentDate: t, dueDate: addDays(t, 7) })}>New lab order</Button>} />
      <Card>
        <CardHeader icon={FlaskConical} title={`${list.filter((l) => l.status !== "Fitted" && l.dueDate <= addDays(t, 7)).length} due this week`} />
        {list.length ? (
          <Table head={["Patient", "Work type", "Tooth", "Shade", "Lab", "Sent", "Due", "Charge", "Status"]}>
            {list.map((l) => {
              const p = db.patients.find((x) => x.id === l.patientId)!;
              const overdue = l.status === "Sent" && l.dueDate < t;
              return (
                <tr key={l.id}>
                  <td><Link to={`/patients/${p.id}`}><PatientLine name={p.name} op={p.opNumber} /></Link></td>
                  <td className="font-semibold">{l.workType}</td>
                  <td className="tnum">{l.tooth}</td>
                  <td>{l.shade}</td>
                  <td className="max-w-[180px] text-[13px]">{l.lab}</td>
                  <td className="tnum">{fmtDate(l.sentDate)}</td>
                  <td className={cn("tnum font-semibold", overdue && "text-down")}>{fmtDate(l.dueDate)}{overdue && " · overdue"}</td>
                  <td className="tnum">{money(l.charge)}</td>
                  <td><Segmented size="sm" label="Lab status" value={l.status} onChange={(s) => setStatus(l, s)} options={["Sent", "Received", "Fitted"]} /></td>
                </tr>
              );
            })}
          </Table>
        ) : <EmptyState icon={FlaskConical} title="No lab work" />}
      </Card>
      <Modal open={!!form} onClose={() => setForm(null)} title="New lab order" footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button><Button disabled={!form?.patientId || !form?.workType || !form?.lab} onClick={save}>Save</Button></>}>
        {form && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Patient" required className="sm:col-span-2"><PatientPicker value={form.patientId ?? null} onChange={(id) => setForm({ ...form, patientId: id ?? undefined })} allowQuickAdd={false} /></Field>
            <Field label="Work type" required><Select value={form.workType || ""} onChange={(e) => setForm({ ...form, workType: e.target.value })} placeholder="—" options={["Crown — PFM", "Crown — Zirconia", "Crown — E-max", "Crown — Metal", "Bridge", "Complete Denture", "Partial Denture", "Aligners", "Night guard"]} /></Field>
            <Field label="Tooth"><Input value={form.tooth || ""} onChange={(e) => setForm({ ...form, tooth: e.target.value })} /></Field>
            <Field label="Shade"><Input value={form.shade || ""} onChange={(e) => setForm({ ...form, shade: e.target.value })} placeholder="e.g. A2" /></Field>
            <Field label="Lab name" required><Input value={form.lab || ""} onChange={(e) => setForm({ ...form, lab: e.target.value })} list="labs" /></Field>
            <datalist id="labs">{[...new Set(db.labOrders.map((l) => l.lab))].map((l) => <option key={l} value={l} />)}</datalist>
            <Field label="Sent date"><Input type="date" value={form.sentDate} onChange={(e) => setForm({ ...form, sentDate: e.target.value })} /></Field>
            <Field label="Due date"><Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></Field>
            <Field label="Lab charge (₹)"><Input type="number" value={form.charge ?? ""} onChange={(e) => setForm({ ...form, charge: Number(e.target.value) })} /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ---------------- Recalls (Recommended) ---------------- */
export function RecallsPage() {
  const db = useDb((d) => d);
  const [booking, setBooking] = useState<BookingDefaults | null>(null);
  const [add, setAdd] = useState<{ patientId: string | null; due: string; reason: string } | null>(null);
  if (!db.settings.modules.recalls) return <ModuleOff name="Recalls" />;
  const t = todayISO();
  // Automatic 6-month check-up list: patients whose last completed visit is ~6 months ago and no future booking
  const auto = db.patients.filter((p) => {
    const last = db.appointments.filter((a) => a.patientId === p.id && a.status === "Completed").map((a) => a.date).sort().pop() || p.registeredAt;
    const future = db.appointments.some((a) => a.patientId === p.id && a.date >= t && ["Scheduled", "Confirmed"].includes(a.status));
    return !future && last <= addDays(t, -150) && !db.recalls.some((r) => r.patientId === p.id && r.status !== "Done");
  });
  const list = [...db.recalls].filter((r) => r.status !== "Done").sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const set = (r: Recall, status: Recall["status"]) => mutate((d) => { d.recalls.find((x) => x.id === r.id)!.status = status; }, { action: "update", entity: "Recall", detail: `${r.reason} → ${status}`, patientId: r.patientId });
  return (
    <div>
      <PageHeader crumbs={[{ label: "Clinic" }, { label: "Recalls" }]} title={<span className="flex items-center gap-3">Recalls <Chip>Recommended</Chip></span>} subtitle="Automatic 6-month check-up / scaling recalls, plus follow-up dates after treatment" actions={<Button icon={Plus} onClick={() => setAdd({ patientId: null, due: addDays(t, 180), reason: "6-month check-up" })}>Add recall</Button>} />
      <Card>
        <CardHeader icon={BellRing} title="Due recalls" subtitle={`${list.length} open`} />
        {list.length ? (
          <Table head={["Patient", "Reason", "Due", "Status", "Actions"]}>
            {list.map((r) => {
              const p = db.patients.find((x) => x.id === r.patientId)!;
              return (
                <tr key={r.id}>
                  <td><Link to={`/patients/${p.id}`}><PatientLine name={p.name} op={p.opNumber} /></Link></td>
                  <td>{r.reason}</td>
                  <td className={cn("tnum font-semibold", r.dueDate < t && "text-down")}>{fmtDate(r.dueDate)}</td>
                  <td><Chip tone={r.status === "Due" ? "amber" : r.status === "Booked" ? "green" : "blue"}>{r.status}</Chip></td>
                  <td>
                    <div className="flex flex-wrap gap-1">
                      <a href={waLink(p.phone, `Hi ${p.name}, this is a reminder from Gowsalya Dental Care for your ${r.reason.toLowerCase()}. Please call us to book a convenient time.`)} target="_blank" rel="noreferrer" onClick={() => set(r, "Contacted")}><Button size="sm" variant="secondary" icon={MessageCircle}>Remind</Button></a>
                      <Button size="sm" icon={CalendarPlus} onClick={() => setBooking({ patientId: p.id, purpose: r.reason, date: r.dueDate > t ? r.dueDate : t })}>Book</Button>
                      <Button size="sm" variant="ghost" onClick={() => set(r, "Done")}>Done</Button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        ) : <EmptyState icon={BellRing} title="No recalls due" />}
      </Card>
      {auto.length > 0 && (
        <Card className="mt-4">
          <CardHeader title="Suggested 6-month recalls" subtitle="No visit in 5+ months and nothing booked" />
          <div className="flex flex-wrap gap-2">
            {auto.map((p) => (
              <button key={p.id} className="rounded-full border border-line px-3 py-1.5 text-[13px] font-semibold hover:border-primary" onClick={() => mutate((d) => { const now = new Date().toISOString(); d.recalls.push({ id: uid(), createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, patientId: p.id, dueDate: t, reason: "6-month check-up / scaling", status: "Due" }); }, { action: "create", entity: "Recall", detail: "6-month recall added", patientId: p.id })}>
                + {p.name}
              </button>
            ))}
          </div>
        </Card>
      )}
      <BookingModal open={!!booking} onClose={() => setBooking(null)} defaults={booking ?? undefined} />
      <Modal open={!!add} onClose={() => setAdd(null)} title="Add recall" footer={<><Button variant="secondary" onClick={() => setAdd(null)}>Cancel</Button><Button disabled={!add?.patientId} onClick={() => { mutate((d) => { const now = new Date().toISOString(); d.recalls.push({ id: uid(), createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, patientId: add!.patientId!, dueDate: add!.due, reason: add!.reason, status: "Due" }); }, { action: "create", entity: "Recall", detail: add!.reason, patientId: add!.patientId! }); setAdd(null); toast("Recall added"); }}>Save</Button></>}>
        {add && (
          <div className="space-y-4">
            <Field label="Patient" required><PatientPicker value={add.patientId} onChange={(id) => setAdd({ ...add, patientId: id })} allowQuickAdd={false} /></Field>
            <Field label="Reason"><Select value={add.reason} onChange={(e) => setAdd({ ...add, reason: e.target.value })} options={["6-month check-up", "6-month check-up / scaling", "Post-treatment follow-up", "Crown review", "Ortho review"]} /></Field>
            <Field label="Due date"><Segmented label="Due in" value="" onChange={(v) => setAdd({ ...add, due: addDays(todayISO(), Number(v)) })} options={[{ value: "7", label: "1 week" }, { value: "30", label: "1 month" }, { value: "90", label: "3 months" }, { value: "180", label: "6 months" }]} size="sm" /><Input type="date" className="mt-2" value={add.due} onChange={(e) => setAdd({ ...add, due: e.target.value })} /></Field>
          </div>
        )}
      </Modal>
    </div>
  );
}

/* ---------------- AI Assistant ---------------- */
export function AIAssistantPage() {
  const db = useDb((d) => d);
  const { role } = useSession();
  const [params] = useSearchParams();
  const patientId = params.get("patient");
  const [msgs, setMsgs] = useState<{ from: "you" | "ai"; text: string }[]>([]);
  const [q, setQ] = useState("");
  const asked = useRef<string | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const ask = (text: string) => {
    if (!text.trim()) return;
    setMsgs((m) => [...m, { from: "you", text }, { from: "ai", text: answer(text, db, role, patientId) }]);
    setQ("");
  };
  useEffect(() => {
    const initial = params.get("q");
    if (initial && asked.current !== initial) {
      asked.current = initial;
      ask(initial);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  useEffect(() => { end.current?.scrollIntoView({ behavior: "smooth" }); }, [msgs]);
  const patient = patientId ? db.patients.find((p) => p.id === patientId) : undefined;
  const cards = [
    { icon: CalendarDays, label: "Today's schedule", tint: "var(--kpi-blue)", q: "Today's schedule" },
    { icon: Wallet, label: "Pending dues", tint: "var(--kpi-butter)", q: "Pending dues" },
    { icon: Pill, label: "Draft prescription", tint: "var(--kpi-rose)", q: patient ? `Draft prescription` : "Draft prescription for Lakshmi R", hide: role !== "doctor" },
    { icon: UserRound, label: "Patient summary", tint: "var(--kpi-lav)", q: patient ? "Summarize this patient" : "Summarize Lakshmi R" },
  ].filter((c) => !c.hide);
  return (
    <div className="mx-auto max-w-[920px]">
      <PageHeader crumbs={[{ label: "Clinic" }, { label: "AI Assistant" }]} title={<span className="flex items-center gap-3">AI Assistant <span className="rounded-full px-2.5 py-0.5 text-[12px] font-bold text-white" style={{ background: "linear-gradient(90deg,#7C5CFC,#5B8DEF)" }}>New</span></span>} subtitle={`Reads only what the ${role === "doctor" ? "doctor" : "receptionist"} role is allowed to see${patient ? ` · context: ${patient.name} (${patient.opNumber})` : ""}`} />
      <section className="card relative overflow-hidden px-5 py-10 text-center md:px-10" style={{ background: "radial-gradient(ellipse at top, var(--primary-soft), var(--card) 70%)" }}>
        <div className="mx-auto w-fit"><Orb size={110} /></div>
        <h2 className="mt-5 text-[26px] font-semibold">Hello Doctor, how can I help today?</h2>
        <p className="mt-1 text-[14px] text-muted">Answers come from your clinic data. Connect an LLM API later in Integrations.</p>
        <div className="mx-auto mt-7 grid max-w-[720px] grid-cols-2 gap-3 md:grid-cols-4">
          {cards.map((c) => (
            <button key={c.label} onClick={() => ask(c.q)} className="flex flex-col items-start gap-3 rounded-[18px] border border-line bg-card p-4 text-left hover:border-primary/40">
              <span className="grid h-10 w-10 place-items-center rounded-[12px]" style={{ background: c.tint }}><c.icon className="h-5 w-5 text-fg" /></span>
              <span className="text-[13.5px] font-semibold">{c.label}</span>
            </button>
          ))}
        </div>
        {msgs.length > 0 && (
          <div className="mx-auto mt-8 max-w-[720px] space-y-3 text-left" aria-live="polite">
            {msgs.map((m, i) => (
              <div key={i} className={cn("flex", m.from === "you" ? "justify-end" : "justify-start")}>
                <div className={cn("max-w-[85%] whitespace-pre-wrap rounded-[18px] px-4 py-3 text-[14px] leading-relaxed", m.from === "you" ? "bg-primary text-white" : "border border-line bg-card")}>
                  {m.from === "ai" && <Sparkles className="mb-1 h-4 w-4 text-primary" />}
                  {m.text}
                </div>
              </div>
            ))}
            <div ref={end} />
          </div>
        )}
        <form className="mx-auto mt-8 flex max-w-[720px] items-center gap-2 rounded-full border border-line bg-card p-2 pl-5" onSubmit={(e) => { e.preventDefault(); ask(q); }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask about a patient, the schedule, dues…" aria-label="Ask the AI assistant" className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
          <button type="button" aria-label="Voice input (coming soon)" className="grid h-11 w-11 place-items-center rounded-full text-muted hover:bg-subtle"><Mic className="h-5 w-5" /></button>
          <button type="submit" aria-label="Send" className="grid h-11 w-11 place-items-center rounded-full bg-primary text-white hover:bg-primary-hover"><SendHorizonal className="h-5 w-5" /></button>
        </form>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {["What's pending for Karthik Rajan?", "Draft estimate for Ramesh Babu", "Summarize GDC-" + todayISO().slice(0, 4) + "-00044"].map((c) => <button key={c} onClick={() => ask(c)} className="min-h-[36px] rounded-full border border-line bg-card px-3 text-[12.5px] font-medium hover:border-primary/40">{c}</button>)}
        </div>
      </section>
    </div>
  );
}

/* ---------------- Integrations ---------------- */
const INTEGRATIONS = [
  { key: "whatsapp", name: "WhatsApp Business", icon: MessageCircle, tint: "#E8F7EE", desc: "Appointment reminders and sharing prescriptions, estimates and bills as links.", fields: ["businessNumber", "template"] },
  { key: "sms", name: "SMS Gateway", icon: MessageSquare, tint: "#EAF2FE", desc: "DLT-registered SMS reminders for patients without WhatsApp.", fields: ["provider", "senderId"] },
  { key: "razorpay", name: "Razorpay / UPI", icon: CreditCard, tint: "#F2EDFE", desc: "Payment links and UPI QR on invoices; auto-mark bills as paid.", fields: ["keyId"] },
  { key: "gcal", name: "Google Calendar", icon: Calendar, tint: "#FEF7E3", desc: "Two-way sync of appointments with the doctor's calendar.", fields: ["calendarId"] },
  { key: "reviews", name: "Google Business Reviews", icon: Star, tint: "#FDEEF1", desc: "Send a review request after a completed treatment.", fields: ["reviewLink"] },
  { key: "backup", name: "Cloud Backup", icon: CloudUpload, tint: "#E6F4F3", desc: "Daily encrypted backup of all records.", fields: ["schedule"] },
];
export function IntegrationsPage() {
  const ints = useDb((d) => d.settings.integrations);
  const [cfg, setCfg] = useState<(typeof INTEGRATIONS)[number] | null>(null);
  const [vals, setVals] = useState<Record<string, string>>({});
  return (
    <div>
      <PageHeader crumbs={[{ label: "Others" }, { label: "Integrations" }]} title="Integrations" subtitle="UI and configuration placeholders — connect real services when the clinic is ready" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {INTEGRATIONS.map((i) => (
          <IntegrationCard
            key={i.key}
            icon={i.icon}
            tint={i.tint}
            name={i.name}
            description={i.desc}
            enabled={!!ints[i.key]?.enabled}
            onToggle={(v) => { mutate((d) => { d.settings.integrations[i.key] = { ...(d.settings.integrations[i.key] || { config: {} }), enabled: v }; }, { action: "update", entity: "Integration", detail: `${i.name} ${v ? "on" : "off"}` }); toast(`${i.name} ${v ? "enabled" : "disabled"}`); }}
            onConfigure={() => { setCfg(i); setVals({ ...(ints[i.key]?.config || {}) }); }}
          />
        ))}
      </div>
      <Modal open={!!cfg} onClose={() => setCfg(null)} title={`Configure ${cfg?.name}`} subtitle="Do not paste secret keys here — they belong in server-side environment variables." footer={<><Button variant="secondary" onClick={() => setCfg(null)}>Cancel</Button><Button onClick={() => { mutate((d) => { d.settings.integrations[cfg!.key] = { enabled: d.settings.integrations[cfg!.key]?.enabled ?? false, config: vals }; }, { action: "update", entity: "Integration", detail: `${cfg!.name} configured` }); toast("Saved"); setCfg(null); }}>Save</Button></>}>
        <div className="space-y-4">
          {cfg?.fields.map((f) => <Field key={f} label={f.replace(/([A-Z])/g, " $1").replace(/^./, (c) => c.toUpperCase())}><Input value={vals[f] || ""} onChange={(e) => setVals({ ...vals, [f]: e.target.value })} /></Field>)}
          {cfg?.key === "whatsapp" && <p className="text-[12.5px] text-muted">Placeholders: {"{name}"}, {"{date}"}, {"{time}"}</p>}
        </div>
      </Modal>
    </div>
  );
}

/* ---------------- Support ---------------- */
export function SupportPage() {
  return (
    <div>
      <PageHeader crumbs={[{ label: "Others" }, { label: "Support" }]} title="Support" subtitle="Quick help for the clinic team" />
      <div className="grid gap-4 md:grid-cols-3">
        <Card><CardHeader icon={Keyboard} title="Shortcuts" /><ul className="space-y-2 text-[13.5px]"><li><kbd className="rounded border border-line px-1.5">Ctrl/⌘ K</kbd> Global search by OP Number, name or phone</li><li><kbd className="rounded border border-line px-1.5">Tab</kbd> / <kbd className="rounded border border-line px-1.5">Enter</kbd> Select teeth on the chart</li><li><kbd className="rounded border border-line px-1.5">Esc</kbd> Close dialogs</li></ul></Card>
        <Card><CardHeader icon={BookOpen} title="Daily workflow" /><ol className="list-decimal space-y-1 pl-4 text-[13.5px]"><li>Register patient → OP Number</li><li>Medical & Dental History</li><li>Clinical Examination → Provisional Diagnosis</li><li>Treatment Plan → Cost Estimation</li><li>Medicine (Tablet)</li><li>Appointment Booking → Bill Generation</li></ol></Card>
        <Card><CardHeader icon={LifeBuoy} title="Contact" /><p className="text-[13.5px] text-muted">For setup help, data import or training, contact your implementation partner.</p><p className="mt-3 flex items-center gap-2 text-[13.5px]"><Mail className="h-4 w-4" /> support@your-it-partner.example</p><p className="mt-2 flex items-center gap-2 text-[13.5px]"><Smartphone className="h-4 w-4" /> Works on desktop, laptop and iPad</p><p className="mt-2 flex items-center gap-2 text-[13.5px]"><ShieldCheck className="h-4 w-4" /> Every clinical change is audit-logged</p></Card>
      </div>
    </div>
  );
}

/* ---------------- 3D Tooth Viewer (SVG fallback) ---------------- */
export function ViewerPage() {
  const db = useDb((d) => d);
  const [pid, setPid] = useState<string | null>(db.patients.find((p) => p.name === "Lakshmi R")?.id ?? db.patients[0]?.id ?? null);
  const [zoom, setZoom] = useState(1);
  const [rot, setRot] = useState(0);
  const [tilt, setTilt] = useState(18);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [mode, setMode] = useState<"rotate" | "move">("rotate");
  const [sel, setSel] = useState<number | null>(null);
  const drag = useRef<{ x: number; y: number } | null>(null);
  if (!db.settings.modules.viewer3d) return <ModuleOff name="3D Tooth Viewer" />;
  const cs = pid ? latestCaseSheet(db, pid) : undefined;
  const thumbs = cs ? Object.keys(cs.exam.findings).map(Number).sort((a, b) => a - b).slice(0, 10) : [];
  return (
    <div>
      <PageHeader crumbs={[{ label: "Clinic" }, { label: "3D Tooth Viewer" }]} title={<span className="flex items-center gap-3">Tooth Viewer <Chip>Recommended</Chip></span>} subtitle="Stylised odontogram with rotate, zoom and move. Clinical data entry always happens in the 2D case-sheet chart." />
      <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
        <Card className="relative overflow-hidden p-0">
          <div className="absolute left-4 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-2 rounded-[16px] border border-line bg-card/90 p-1.5 backdrop-blur">
            <Button variant={mode === "rotate" ? "soft" : "ghost"} size="icon" aria-label="Rotate mode" icon={RotateCw} onClick={() => setMode("rotate")} />
            <Button variant={mode === "move" ? "soft" : "ghost"} size="icon" aria-label="Move mode" icon={Move} onClick={() => setMode("move")} />
            <Button variant="ghost" size="icon" aria-label="Zoom in" icon={ZoomIn} onClick={() => setZoom((z) => Math.min(2.2, z + 0.15))} />
            <Button variant="ghost" size="icon" aria-label="Zoom out" icon={ZoomOut} onClick={() => setZoom((z) => Math.max(0.6, z - 0.15))} />
            <Button variant="ghost" size="icon" aria-label="Reset view" icon={RefreshCcw} onClick={() => { setZoom(1); setRot(0); setTilt(18); setPan({ x: 0, y: 0 }); }} />
          </div>
          <div
            className="flex h-[560px] cursor-grab touch-none items-center justify-center active:cursor-grabbing"
            style={{ background: "radial-gradient(ellipse at center, var(--primary-soft), var(--card) 75%)", perspective: 1200 }}
            onPointerDown={(e) => { drag.current = { x: e.clientX, y: e.clientY }; (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }}
            onPointerMove={(e) => {
              if (!drag.current) return;
              const dx = e.clientX - drag.current.x, dy = e.clientY - drag.current.y;
              drag.current = { x: e.clientX, y: e.clientY };
              if (mode === "rotate") { setRot((r) => r + dx * 0.4); setTilt((t) => Math.max(-10, Math.min(60, t - dy * 0.3))); }
              else setPan((p) => ({ x: p.x + dx, y: p.y + dy }));
            }}
            onPointerUp={() => (drag.current = null)}
            onWheel={(e) => setZoom((z) => Math.max(0.6, Math.min(2.2, z - e.deltaY * 0.001)))}
          >
            <div className="w-[640px] max-w-full transition-transform duration-75" style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotateX(${tilt}deg) rotateZ(${rot}deg)`, transformStyle: "preserve-3d", filter: "drop-shadow(0 30px 30px rgba(7,118,123,.18))" }}>
              {cs ? <ToothChart exam={cs.exam} selected={sel} onSelect={setSel} showLegend={false} /> : <p className="text-center text-muted">Select a patient</p>}
            </div>
          </div>
          <div className="flex gap-2 overflow-x-auto border-t border-line p-3 scrollbar-thin">
            {thumbs.map((t) => (
              <button key={t} onClick={() => setSel(t)} className={cn("tnum min-w-[60px] rounded-[12px] border px-3 py-2 text-[13px] font-semibold", sel === t ? "border-primary bg-primary-soft text-primary" : "border-line")}>#{t}</button>
            ))}
            {!thumbs.length && <span className="text-[13px] text-muted">No findings to show.</span>}
          </div>
        </Card>
        <Card>
          <CardHeader title="Patient" />
          <PatientPicker value={pid} onChange={setPid} allowQuickAdd={false} />
          <p className="mt-4 text-[12.5px] text-muted">A real 3D jaw model (React Three Fiber) can replace this view later; the SVG odontogram stays as the fallback and keeps the same interactions.</p>
        </Card>
      </div>
    </div>
  );
}
