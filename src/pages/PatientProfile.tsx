import { useMemo, useState, type ReactNode } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { Bar, BarChart, Cell, ResponsiveContainer, XAxis, YAxis, Tooltip } from "recharts";
import {
  Activity, CalendarDays, CalendarPlus, ClipboardList, FilePlus2, FileSignature, FileImage, HeartPulse, History, IdCard, LayoutGrid, ListChecks, MessageSquareText,
  Phone, Pill, Printer, Receipt, ScanFace, Stethoscope, Calculator, Clock, MapPin, Briefcase, Heart, Pencil, Droplet, Gauge, Wind, Soup, Brain, CircleHelp,
} from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Avatar, Button, Card, CardHeader, Chip, EmptyState, KV, Segmented, Table, Tabs } from "@/components/ui";
import { AiCard, AlertBadges, ApptStatusChip, Donut, InsightOverlay, LegendStats, RangeBar, WorkflowStepper } from "@/components/signature";
import { ToothChart } from "@/components/dental/ToothChart";
import { TreatmentPlanPanel } from "@/components/patient/Treatment";
import { EstimatePanel } from "@/components/patient/Estimates";
import { RxPanel } from "@/components/patient/Rx";
import { BillsPanel } from "@/components/patient/Bills";
import { BookingModal, type BookingDefaults } from "@/components/patient/Booking";
import { AttachmentsPanel } from "@/components/patient/Attachments";
import { ConsentPanel } from "@/components/patient/Consent";
import { mutate, toast, useDb, useSession } from "@/lib/store";
import { activePlan, estimateTotals, invoiceTotals, lastVisit, latestCaseSheet, nextAppointment, patientAlerts, patientBalance, planProgress, workflow } from "@/lib/clinic";
import { FINDINGS, dmft, examSummary, intraOralSummary, orthoSummary, teethPresent, teethWith, toothName } from "@/lib/dental";
import { CONDITIONS, type ConditionKey } from "@/lib/types";
import { cn, fmtDate, fmtDateTime, fmtTime, money, todayISO, uid } from "@/lib/utils";
import { newCaseSheet } from "./CaseSheet";

type TabKey = "overview" | "case-sheet" | "treatment-plan" | "cost-estimation" | "medicine" | "appointments" | "bills" | "files" | "consent" | "timeline";

const COND_ICON: Record<ConditionKey, typeof Heart> = { diabetes: Droplet, bp: Gauge, thyroid: Activity, cardiovascular: Heart, gastrointestinal: Soup, respiratory: Wind, others: CircleHelp };

export function PatientProfile() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const { role } = useSession();
  const doc = role === "doctor";
  const db = useDb((d) => d);
  const p = db.patients.find((x) => x.id === id);
  const tab = (params.get("tab") as TabKey) || "overview";
  const setTab = (t: TabKey) => setParams({ tab: t });
  const [booking, setBooking] = useState<BookingDefaults | null>(null);

  if (!p) return <EmptyState icon={IdCard} title="Patient not found" action={<Link to="/patients"><Button>Back to Patients</Button></Link>} />;

  const alerts = patientAlerts(db, p.id);
  const wf = workflow(db, p.id);
  const bal = patientBalance(db, p.id);
  const visits = db.visits.filter((v) => v.patientId === p.id).sort((a, b) => b.visitNo - a.visitNo);

  const newVisit = () => {
    mutate((d) => {
      const prev = latestCaseSheet(d, p.id);
      const now = new Date().toISOString();
      const vid = uid();
      const no = Math.max(0, ...d.visits.filter((v) => v.patientId === p.id).map((v) => v.visitNo)) + 1;
      d.visits.push({ id: vid, createdAt: now, updatedAt: now, createdBy: "", patientId: p.id, visitNo: no, date: todayISO() });
      d.caseSheets.push(newCaseSheet(p.id, vid, prev));
    }, { action: "create", entity: "Visit", detail: `New visit started (same OP Number ${p.opNumber})`, patientId: p.id });
    toast("New visit started — previous case sheet kept unchanged");
    nav(`/patients/${p.id}/case-sheet?step=3`);
  };

  const tabs: { value: TabKey; label: string; icon: typeof LayoutGrid; hidden?: boolean }[] = [
    { value: "overview", label: "Overview", icon: LayoutGrid },
    { value: "case-sheet", label: "Case Sheet", icon: ClipboardList },
    { value: "treatment-plan", label: "Treatment Plan", icon: ListChecks },
    { value: "cost-estimation", label: "Cost Estimation", icon: Calculator },
    { value: "medicine", label: "Medicine (Tablet)", icon: Pill, hidden: !doc },
    { value: "appointments", label: "Appointments", icon: CalendarDays },
    { value: "bills", label: "Bills", icon: Receipt },
    { value: "files", label: "Files & X-rays", icon: FileImage, hidden: !doc },
    { value: "consent", label: "Consent Forms", icon: FileSignature, hidden: !doc || !db.settings.modules.consent },
    { value: "timeline", label: "Timeline", icon: History },
  ];

  return (
    <div>
      <PageHeader
        crumbs={[{ label: "Patients", to: "/patients" }, { label: `${p.name} · ${p.opNumber}` }]}
        title="Patient Profile"
        subtitle={`Registered ${fmtDate(p.registeredAt)} · ${visits.length} visit${visits.length > 1 ? "s" : ""} under the same OP Number`}
        actions={
          <>
            {doc && <Link to={`/print/case-sheet/${p.id}`} target="_blank"><Button variant="secondary" icon={Printer}>Generate Report</Button></Link>}
            {doc && <Button variant="secondary" icon={FilePlus2} onClick={newVisit}>New visit</Button>}
            <Button icon={CalendarPlus} onClick={() => setBooking({ patientId: p.id })}>Book appointment</Button>
          </>
        }
      />

      {/* Header */}
      <section className="card mb-4 p-5 fade-up md:p-6">
        <div className="flex flex-wrap items-start gap-5">
          <Avatar name={p.name} size={72} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[22px] font-semibold">{p.name}</h2>
              <span className="tnum rounded-full bg-primary-soft px-3 py-1 text-[13px] font-bold text-primary" title="OP Number — generated automatically, not editable">{p.opNumber}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1 text-[13.5px] text-muted">
              <span>{p.age} y · {p.gender}</span>
              <span className="inline-flex items-center gap-1.5"><Briefcase className="h-4 w-4" />{p.occupation || "—"}</span>
              <span className="inline-flex items-center gap-1.5"><Heart className="h-4 w-4" />{p.maritalStatus}</span>
              <a href={`tel:+91${p.phone}`} className="tnum inline-flex items-center gap-1.5 hover:text-primary"><Phone className="h-4 w-4" />+91 {p.phone}</a>
            </div>
            <div className="mt-3"><AlertBadges alerts={alerts} /></div>
          </div>
          <div className="rounded-[16px] bg-subtle px-5 py-3 text-right">
            <p className="text-[12px] font-semibold text-muted">Balance due</p>
            <p className={cn("tnum text-[24px] font-semibold", bal > 0 ? "text-down" : "text-up")}>{money(bal)}</p>
            {bal > 0 && <button className="text-[12.5px] font-semibold text-primary underline" onClick={() => setTab("bills")}>Collect payment</button>}
          </div>
        </div>
        <div className="mt-5">
          <p className="mb-2 text-[12px] font-bold uppercase tracking-wider text-muted">Doctor's workflow</p>
          <WorkflowStepper state={wf} patientId={p.id} />
        </div>
      </section>

      <Tabs tabs={tabs} value={tab} onChange={setTab} className="mb-4" />

      {tab === "overview" && <Overview patientId={p.id} onTab={setTab} />}
      {tab === "case-sheet" && <CaseSheetTab patientId={p.id} />}
      {tab === "treatment-plan" && <Card><CardHeader icon={ListChecks} title="Treatment Plan" subtitle={doc ? "Built from the diagnosis · status Planned → In Progress → Completed" : "Read-only for reception"} /><TreatmentPlanPanel patientId={p.id} /></Card>}
      {tab === "cost-estimation" && <Card><CardHeader icon={Calculator} title="Cost Estimation" subtitle="Generated from the Treatment Plan using Procedure Master prices" /><EstimatePanel patientId={p.id} /></Card>}
      {tab === "medicine" && doc && <Card><CardHeader icon={Pill} title="Medicine (Tablet)" subtitle="Prescriptions — medical alerts and allergy checks shown before prescribing" /><RxPanel patientId={p.id} /></Card>}
      {tab === "appointments" && <Card><CardHeader icon={CalendarDays} title="Appointment Booking" action={<Button size="sm" icon={CalendarPlus} onClick={() => setBooking({ patientId: p.id })}>Book</Button>} /><PatientAppointments patientId={p.id} onEdit={(aid) => setBooking({ editId: aid })} /></Card>}
      {tab === "bills" && <Card><CardHeader icon={Receipt} title="Bill Generation" subtitle="Part-payments, receipts and the running ledger" /><BillsPanel patientId={p.id} /></Card>}
      {tab === "files" && doc && <Card><CardHeader icon={FileImage} title="Files & X-rays" /><AttachmentsPanel patientId={p.id} /></Card>}
      {tab === "consent" && doc && <Card><CardHeader icon={FileSignature} title="Consent Forms" /><ConsentPanel patientId={p.id} /></Card>}
      {tab === "timeline" && <Card><CardHeader icon={History} title="Timeline" subtitle="Every visit, record change and payment" /><Timeline patientId={p.id} /></Card>}

      <BookingModal open={!!booking} onClose={() => setBooking(null)} defaults={booking ?? undefined} />
    </div>
  );
}

/* ---------------- Overview bento ---------------- */
function Overview({ patientId, onTab }: { patientId: string; onTab: (t: TabKey) => void }) {
  const { role } = useSession();
  const doc = role === "doctor";
  const nav = useNavigate();
  const db = useDb((d) => d);
  const modules = db.settings.modules;
  const p = db.patients.find((x) => x.id === patientId)!;
  const cs = latestCaseSheet(db, patientId);
  const plan = activePlan(db, patientId);
  const prog = planProgress(plan);
  const [sel, setSel] = useState<number | null>(null);
  const [insightOpen, setInsightOpen] = useState(true);
  const [notation, setNotation] = useState<"FDI" | "Palmer">("FDI");
  const attention = useMemo(() => {
    if (!cs) return [];
    const order: (keyof typeof FINDINGS)[] = ["caries", "fractured", "missing", "mobility"];
    const out: { t: number; label: string }[] = [];
    for (const k of order) for (const t of teethWith(cs.exam.findings, k)) if (!out.some((o) => o.t === t)) out.push({ t, label: FINDINGS[k].label.replace("Decayed / ", "") });
    return out;
  }, [cs]);

  const est = db.estimates.filter((e) => e.patientId === patientId && !e.deletedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0];
  const estT = est ? estimateTotals(est) : null;
  const invs = db.invoices.filter((i) => i.patientId === patientId && !i.cancelled);
  const paid = invs.reduce((a, i) => a + invoiceTotals(i).paid, 0);
  const billed = invs.reduce((a, i) => a + invoiceTotals(i).grand, 0);
  const rx = db.prescriptions.filter((r) => r.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))[0];
  const next = nextAppointment(db, patientId);
  const last = lastVisit(db, patientId);
  const vit = cs?.exam.vitals;
  const nextItem = plan?.items.find((i) => i.status === "In Progress") || plan?.items.find((i) => i.status === "Planned");
  const procName = (pid: string) => db.procedures.find((x) => x.id === pid)?.name;
  const selItems = sel ? plan?.items.filter((i) => i.tooth === sel) ?? [] : [];
  const ask = (q: string) => nav(`/ai?patient=${patientId}&q=${encodeURIComponent(q)}`);

  const detailsCard = (
    <Card delay={60}>
      <CardHeader icon={IdCard} title="Patient Details" action={<Link to={`/patients/${patientId}/case-sheet?step=1`}><Button size="sm" variant="ghost" icon={Pencil} aria-label="Edit patient details" /></Link>} />
      <dl className="grid grid-cols-2 gap-4">
        <KV k="Name" v={p.name} />
        <KV k="Age" v={`${p.age} years${p.dob ? ` (${fmtDate(p.dob)})` : ""}`} />
        <KV k="Occupation" v={p.occupation} />
        <KV k="Marital Status" v={p.maritalStatus} />
        <KV k="Phone Number" v={<span className="tnum">+91 {p.phone}</span>} />
        <KV k="OP Number" v={<span className="tnum">{p.opNumber}</span>} />
        <KV className="col-span-2" k={<span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" />Address</span>} v={[p.address.door, p.address.area, p.address.city, p.address.district, p.address.state, p.address.pin].filter(Boolean).join(", ")} />
        {p.emergencyName && <KV className="col-span-2" k="Emergency contact" v={`${p.emergencyName} · ${p.emergencyPhone}${p.guardianName ? ` · Guardian: ${p.guardianName}` : ""}`} />}
      </dl>
    </Card>
  );

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-12">
      {/* Hero dental chart */}
      {doc && cs && (
        <Card className="relative lg:col-span-2 xl:col-span-7 xl:row-span-2" delay={0}>
          <CardHeader
            icon={ScanFace}
            title="Dental chart"
            subtitle={examSummary(cs.exam, { caries: modules.caries })}
            action={<Segmented size="sm" label="Notation" value={notation} onChange={setNotation} options={["FDI", "Palmer"]} />}
          />
          <div className="relative">
            <ToothChart exam={cs.exam} notation={notation} selected={sel} onSelect={(t) => setSel(sel === t ? null : t)} hideCaries={!modules.caries} />
            {insightOpen && attention.length > 0 && !sel && (
              <div className="absolute left-0 top-0 w-full max-w-[360px]">
                <InsightOverlay
                  title={`${attention.length} teeth need attention`}
                  lines={attention.slice(0, 4).map((a) => <span key={a.t} className="tnum">{a.t} {a.label}</span>)}
                  onShow={() => { setSel(attention[0].t); setInsightOpen(false); }}
                  onDismiss={() => setInsightOpen(false)}
                />
              </div>
            )}
            {sel && (
              <div className="absolute right-0 top-0 w-full max-w-[300px] rounded-[16px] border border-line bg-card/95 p-4 backdrop-blur fade-up">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="tnum text-[18px] font-semibold">Tooth {sel}</p>
                    <p className="text-[12.5px] text-muted">{toothName(sel)}</p>
                  </div>
                  <button className="text-[12.5px] font-semibold text-primary" onClick={() => setSel(null)}>Close</button>
                </div>
                <p className="mt-3 text-[11.5px] font-bold uppercase tracking-wider text-muted">Findings</p>
                <div className="mt-1 flex flex-wrap gap-1.5">
                  {(cs.exam.findings[String(sel)] || []).map((f, i) => <Chip key={i} tone="neutral"><span className="h-2 w-2 rounded-full" style={{ background: FINDINGS[f.type].color }} />{FINDINGS[f.type].label}{f.detail ? ` · ${f.detail}` : ""}</Chip>)}
                  {!(cs.exam.findings[String(sel)] || []).length && <span className="text-[13px] text-muted">None recorded</span>}
                </div>
                <p className="mt-3 text-[11.5px] font-bold uppercase tracking-wider text-muted">Treatment & cost</p>
                {selItems.length ? (
                  <ul className="mt-1 space-y-1 text-[13px]">
                    {selItems.map((i) => <li key={i.id} className="flex justify-between gap-2"><span>{procName(i.procedureId)} <span className="text-muted">· {i.status}</span></span><span className="tnum font-semibold">{money(db.procedures.find((x) => x.id === i.procedureId)?.price ?? 0)}</span></li>)}
                  </ul>
                ) : <p className="mt-1 text-[13px] text-muted">No treatment planned for this tooth.</p>}
                <Link to={`/patients/${patientId}/case-sheet?step=4`} className="mt-3 inline-block text-[12.5px] font-semibold text-primary underline">Edit in case sheet</Link>
              </div>
            )}
          </div>
        </Card>
      )}

      {detailsCard && <div className="xl:col-span-5">{detailsCard}</div>}

      {doc && cs && (
        <Card className="xl:col-span-5" delay={90}>
          <CardHeader icon={HeartPulse} title="Past Medical History" action={<Link to={`/patients/${patientId}/case-sheet?step=2`}><Button size="sm" variant="ghost" icon={Pencil} aria-label="Edit medical history" /></Link>} />
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-4">
            {CONDITIONS.filter((c) => c.key !== "others").map((c) => {
              const e = cs.medical.conditions[c.key];
              const Icon = COND_ICON[c.key];
              return (
                <div key={c.key} title={e.note} className={cn("flex flex-col items-center gap-1 rounded-[14px] border px-2 py-2.5 text-center", e.yes ? "border-down/30 bg-down-bg text-down" : "border-line text-muted")}>
                  <Icon className="h-5 w-5" aria-hidden />
                  <span className="text-[12px] font-semibold">{c.label}</span>
                  <span className="text-[11px] font-semibold">{e.yes ? "Yes" : "No"}</span>
                </div>
              );
            })}
            <div className={cn("flex flex-col items-center gap-1 rounded-[14px] border px-2 py-2.5 text-center", cs.medical.conditions.others.yes ? "border-warn-line/40 bg-warn-bg text-warn" : "border-line text-muted")}>
              <CircleHelp className="h-5 w-5" /><span className="text-[12px] font-semibold">Others</span><span className="text-[11px] font-semibold">{cs.medical.conditions.others.yes ? "Yes" : "No"}</span>
            </div>
          </div>
          <ul className="mt-3 space-y-1.5 text-[13px]">
            {CONDITIONS.filter((c) => cs.medical.conditions[c.key].yes && cs.medical.conditions[c.key].note).map((c) => (
              <li key={c.key} className={cn(c.key === "others" && "rounded-[10px] bg-warn-bg px-2.5 py-1.5")}><span className="font-semibold">{c.label}:</span> {cs.medical.conditions[c.key].note}</li>
            ))}
            {cs.medical.allergies && <li><span className="font-semibold text-down">Allergy:</span> {cs.medical.allergies}</li>}
            {cs.medical.currentMedications && <li><span className="font-semibold">Current medications:</span> {cs.medical.currentMedications}</li>}
          </ul>
        </Card>
      )}

      {doc && cs && (
        <Card className="xl:col-span-4" delay={120}>
          <CardHeader icon={MessageSquareText} title="Dental History" action={<Link to={`/patients/${patientId}/case-sheet?step=3`}><Button size="sm" variant="ghost" icon={Pencil} aria-label="Edit dental history" /></Link>} />
          <p className="text-[12px] font-medium text-muted">Chief Complaint</p>
          <p className="mt-0.5 text-[16px] font-semibold leading-snug">{cs.dental.chiefComplaint || "—"}</p>
          <dl className="mt-4 space-y-3">
            <KV k="History of Present Illness" v={[cs.dental.hpi.onset && `${cs.dental.hpi.onset} onset`, cs.dental.hpi.duration, cs.dental.hpi.painType.join("/"), cs.dental.hpi.triggers.length ? `worse with ${cs.dental.hpi.triggers.join(", ").toLowerCase()}` : "", cs.dental.hpi.swelling ? "swelling present" : "", cs.dental.hpi.relieving].filter(Boolean).join(" · ")} />
            <KV k="Past Dental History" v={[cs.dental.past.procedures.join(", "), cs.dental.past.lastVisit && `last visit ${cs.dental.past.lastVisit.toLowerCase()}`, cs.dental.past.habits.length ? `habits: ${cs.dental.past.habits.join(", ")}` : "", cs.dental.past.brushing].filter(Boolean).join(" · ")} />
          </dl>
        </Card>
      )}

      {doc && cs && (
        <Card className="xl:col-span-4" delay={150}>
          <CardHeader icon={ScanFace} title="Clinical Examination" action={modules.dmft ? <Chip tone="teal">DMFT {dmft(cs.exam).total}</Chip> : undefined} />
          <dl className="grid grid-cols-3 gap-3">
            <KV k="Number of Teeth" v={<span className="tnum">{teethPresent(cs.exam)}</span>} />
            {(["missing", "filled", "fractured", "discolored", "wasting", "mobility"] as const).map((k) => (
              <KV key={k} k={k === "wasting" ? "Wasting Disease" : `${FINDINGS[k].label} Teeth`.replace("Mobility Teeth", "Mobility")} v={<span className="tnum">{teethWith(cs.exam.findings, k).join(", ") || "—"}</span>} />
            ))}
            <KV k="Ortho" v={orthoSummary(cs.exam)} className="col-span-2" />
            <KV k="Intra Oral Examination" v={intraOralSummary(cs.exam)} className="col-span-3" />
          </dl>
        </Card>
      )}

      {doc && cs && (
        <Card className="xl:col-span-4" delay={180}>
          <CardHeader icon={Stethoscope} title="Provisional Diagnosis" action={<Link to={`/patients/${patientId}/case-sheet?step=5`}><Button size="sm" variant="ghost" icon={Pencil} aria-label="Edit diagnosis" /></Link>} />
          {cs.diagnoses.length ? (
            <ul className="space-y-2.5">
              {cs.diagnoses.map((d) => (
                <li key={d.id} className="flex items-start gap-3 rounded-[12px] bg-subtle px-3 py-2.5">
                  <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[14px] font-semibold">{d.text}{d.kind === "final" && <Chip tone="teal" className="ml-2">Final</Chip>}</span>
                    <span className="tnum block text-[12px] text-muted">{d.teeth.length ? `Teeth ${d.teeth.join(", ")} · ` : ""}{fmtDate(d.date)}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : <p className="text-[13px] text-muted">Not recorded yet.</p>}
        </Card>
      )}

      <Card className="xl:col-span-4" delay={210}>
        <CardHeader icon={ListChecks} title="Treatment Plan" subtitle={plan ? `${plan.label} · ${prog.pct}% complete` : undefined} action={<Button size="sm" variant="ghost" onClick={() => onTab("treatment-plan")}>Open</Button>} />
        {plan ? (
          <>
            <div className="h-[130px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={[{ n: "Planned", v: prog.planned }, { n: "In Progress", v: prog.inProgress }, { n: "Completed", v: prog.completed }]} margin={{ top: 8, right: 4, left: -28, bottom: 0 }}>
                  <XAxis dataKey="n" tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} />
                  <Tooltip cursor={{ fill: "var(--subtle)" }} contentStyle={{ borderRadius: 12, border: "1px solid var(--border)", background: "var(--card)" }} />
                  <Bar dataKey="v" radius={[8, 8, 8, 8]} barSize={34}>
                    {["#C7CDCB", "#07767B", "#5DC19E"].map((c) => <Cell key={c} fill={c} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            {nextItem && <p className="mt-2 rounded-[12px] bg-primary-soft px-3 py-2 text-[13px]"><span className="font-semibold text-primary">Next procedure:</span> {procName(nextItem.procedureId)}{nextItem.tooth ? ` (${nextItem.tooth})` : ""} · {nextItem.status}</p>}
          </>
        ) : <p className="text-[13px] text-muted">No plan yet.</p>}
      </Card>

      <Card className="xl:col-span-4" delay={240}>
        <CardHeader icon={Calculator} title="Cost Estimation" action={<Button size="sm" variant="ghost" onClick={() => onTab("cost-estimation")}>Open</Button>} />
        {est && estT ? (
          <>
            <div className="mb-2 flex items-center justify-between">
              <span className="text-[13px] text-muted">Plan total · <span className="tnum">{est.number}</span></span>
              <Chip tone={est.status === "Accepted" ? "green" : est.status === "Declined" ? "red" : est.status === "Shared" ? "blue" : "neutral"}>{est.status === "Accepted" ? "Approved" : est.status}</Chip>
            </div>
            <Donut size={150} thickness={18} segments={[{ name: "Paid", value: paid, color: "#5DC19E" }, { name: "Balance", value: Math.max(0, estT.grand - paid), color: "#07767B" }]} center={`${estT.grand ? Math.min(100, Math.round((paid / estT.grand) * 100)) : 0}%`} sub="paid" />
            <LegendStats items={[{ label: "Total", value: money(estT.grand).replace(".00", ""), color: "#C7CDCB" }, { label: "Paid", value: money(paid).replace(".00", ""), color: "#5DC19E" }, { label: "Balance", value: money(Math.max(0, Math.max(estT.grand, billed) - paid)).replace(".00", ""), color: "#07767B" }]} />
          </>
        ) : <p className="text-[13px] text-muted">No estimate yet.</p>}
      </Card>

      {doc && modules.vitals && (
        <Card className="xl:col-span-4" delay={270}>
          <CardHeader icon={Activity} title="Key Health Parameters" subtitle="From vitals at the latest visit" />
          <div className="space-y-5">
            <RangeBar label="Blood Sugar (RBS)" value={vit?.rbs} unit="mg/dL" min={60} max={300} optimal={[70, 140]} />
            <RangeBar label="Blood Pressure" value={vit?.bpSys} display={vit?.bpSys ? `${vit.bpSys}/${vit.bpDia}` : undefined} unit="mmHg" min={90} max={180} optimal={[90, 130]} />
            <RangeBar label="HbA1c" value={vit?.hba1c} unit="%" min={4} max={11} optimal={[4, 6.5]} />
          </div>
        </Card>
      )}

      <Card className="xl:col-span-4" delay={300}>
        <CardHeader icon={Clock} title="Last Visit" />
        <dl className="grid grid-cols-2 gap-4">
          <KV k="Last examination" v={fmtDate(last)} />
          <KV k="Next appointment" v={next ? `${fmtDate(next.date)}, ${fmtTime(next.time)}` : "Not booked"} />
          {next && <KV className="col-span-2" k="Purpose" v={next.purpose} />}
        </dl>
        <div className="mt-4 flex gap-2">
          {doc && <Button size="sm" variant="secondary" onClick={() => onTab("case-sheet")}>View case sheet</Button>}
          <Button size="sm" variant="secondary" icon={History} onClick={() => onTab("timeline")}>History</Button>
        </div>
      </Card>

      {doc && (
        <Card className="xl:col-span-4" delay={330}>
          <CardHeader icon={Pill} title="Medicine (Tablet)" subtitle={rx ? `Current prescription · ${fmtDate(rx.date)}` : undefined} action={<Button size="sm" variant="ghost" onClick={() => onTab("medicine")}>Show more</Button>} />
          {rx ? (
            <ul className="space-y-2">
              {rx.items.slice(0, 3).map((it) => (
                <li key={it.id} className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-kpi-blue text-[#2F5FC4]"><Pill className="h-4 w-4" /></span>
                  <span className="min-w-0 flex-1"><span className="block truncate text-[13.5px] font-semibold">{it.name} {it.strength}</span><span className="block text-[12px] text-muted">{it.timing} · {it.days} days</span></span>
                  <span className="tnum rounded-full bg-primary-soft px-2.5 py-1 text-[12.5px] font-bold text-primary">{it.dosage}</span>
                </li>
              ))}
            </ul>
          ) : <p className="text-[13px] text-muted">No prescription yet.</p>}
        </Card>
      )}

      <div className="lg:col-span-2 xl:col-span-4">
        <AiCard title={`Ask about ${p.name.split(" ")[0]}`} prompts={doc ? ["Summarize this patient", "Draft estimate", "What's pending?"] : ["What's pending?", "Draft estimate"]} onAsk={ask} className="h-full" />
      </div>
    </div>
  );
}

/* ---------------- Case sheet (read-only, per visit) ---------------- */
function CaseSheetTab({ patientId }: { patientId: string }) {
  const { role } = useSession();
  const db = useDb((d) => d);
  const modules = db.settings.modules;
  const sheets = db.caseSheets.filter((c) => c.patientId === patientId).map((c) => ({ c, v: db.visits.find((v) => v.id === c.visitId)! })).sort((a, b) => (b.v?.visitNo ?? 0) - (a.v?.visitNo ?? 0));
  const [vid, setVid] = useState(sheets[0]?.c.id);
  const cur = sheets.find((s) => s.c.id === vid) ?? sheets[0];
  if (role !== "doctor")
    return <Card><p className="text-[13.5px]">Reception can edit <Link to={`/patients/${patientId}/case-sheet?step=1`} className="font-semibold text-primary underline">Patient Details (Step 1)</Link>. Clinical steps are visible to the doctor only.</p></Card>;
  if (!cur) return <EmptyState icon={ClipboardList} title="No case sheet" />;
  const cs = cur.c;
  const Section = ({ n, title, children, done }: { n: number; title: string; children: ReactNode; done: boolean }) => (
    <div className="rounded-[16px] border border-line p-4">
      <div className="mb-3 flex items-center justify-between">
        <h4 className="text-[14.5px] font-semibold">{n}. {title}</h4>
        <div className="flex items-center gap-2">
          <Chip tone={done ? "green" : "amber"}>{done ? "✓ Complete" : "Incomplete"}</Chip>
          {cur === sheets[0] && <Link to={`/patients/${patientId}/case-sheet?step=${n}`}><Button size="sm" variant="ghost" icon={Pencil} aria-label={`Edit ${title}`} /></Link>}
        </div>
      </div>
      {children}
    </div>
  );
  return (
    <Card>
      <CardHeader icon={ClipboardList} title="Case Sheet" subtitle="Stored per visit — earlier visits are never overwritten" action={<div className="flex gap-2"><Link to={`/print/case-sheet/${patientId}`} target="_blank"><Button size="sm" variant="secondary" icon={Printer}>Print</Button></Link><Link to={`/patients/${patientId}/case-sheet`}><Button size="sm" icon={Pencil}>Edit</Button></Link></div>} />
      <div className="mb-4 flex flex-wrap gap-2">
        {sheets.map((s) => (
          <button key={s.c.id} onClick={() => setVid(s.c.id)} className={cn("rounded-full border px-3 py-1.5 text-[13px] font-semibold", s.c.id === cur.c.id ? "border-primary bg-primary-soft text-primary" : "border-line")}>
            Visit {s.v?.visitNo} · {fmtDate(s.v?.date)}
          </button>
        ))}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Section n={1} title="Patient Details" done={cs.steps[1]}><p className="text-[13.5px]">See Overview → Patient Details.</p></Section>
        <Section n={2} title="Past Medical History" done={cs.steps[2]}>
          <ul className="space-y-1 text-[13.5px]">{CONDITIONS.map((c) => <li key={c.key}><span className="font-semibold">{c.label}:</span> {cs.medical.conditions[c.key].yes ? `Yes — ${cs.medical.conditions[c.key].note || "no note"}` : "No"}</li>)}</ul>
        </Section>
        <Section n={3} title="Dental History" done={cs.steps[3]}>
          <dl className="space-y-2"><KV k="Chief Complaint" v={cs.dental.chiefComplaint} /><KV k="History of Present Illness" v={[cs.dental.hpi.onset, cs.dental.hpi.duration, cs.dental.hpi.painType.join(", "), cs.dental.hpi.triggers.join(", "), cs.dental.hpi.relieving, cs.dental.hpi.swelling ? "Swelling" : ""].filter(Boolean).join(" · ")} /><KV k="Past Dental History" v={[cs.dental.past.procedures.join(", "), cs.dental.past.lastVisit, cs.dental.past.habits.join(", "), cs.dental.past.brushing].filter(Boolean).join(" · ")} /></dl>
        </Section>
        <Section n={4} title="Clinical Examination" done={cs.steps[4]}>
          <p className="text-[13.5px]">{examSummary(cs.exam, { caries: modules.caries })}</p>
          <p className="mt-1 text-[13px] text-muted">{intraOralSummary(cs.exam)} · {orthoSummary(cs.exam)}</p>
          <div className="mt-2"><ToothChart exam={cs.exam} compact showLegend={false} hideCaries={!modules.caries} /></div>
        </Section>
        <Section n={5} title="Provisional Diagnosis" done={cs.steps[5]}>
          <ul className="space-y-1 text-[13.5px]">{cs.diagnoses.map((d) => <li key={d.id}>{d.text}{d.teeth.length ? ` (${d.teeth.join(", ")})` : ""} <span className="text-muted">· {d.kind} · {fmtDate(d.date)}</span></li>)}{!cs.diagnoses.length && <li className="text-muted">—</li>}</ul>
        </Section>
      </div>
    </Card>
  );
}

function PatientAppointments({ patientId, onEdit }: { patientId: string; onEdit: (id: string) => void }) {
  const list = useDb((d) => d.appointments.filter((a) => a.patientId === patientId && !a.deletedAt).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time)));
  if (!list.length) return <EmptyState icon={CalendarDays} title="No appointments yet" />;
  const t = todayISO();
  return (
    <Table head={["Date", "Time", "Purpose", "Duration", "Status", ""]}>
      {list.map((a) => (
        <tr key={a.id} className={cn(a.date < t && "text-muted")}>
          <td className="tnum font-semibold">{fmtDate(a.date)}{a.date === t && <Chip tone="teal" className="ml-2">Today</Chip>}</td>
          <td className="tnum">{fmtTime(a.time)}</td>
          <td>{a.purpose}{a.walkIn && <Chip tone="lavender" className="ml-2">Walk-in #{a.token}</Chip>}</td>
          <td className="tnum">{a.duration} min</td>
          <td><ApptStatusChip s={a.status} /></td>
          <td>{a.date >= t && ["Scheduled", "Confirmed"].includes(a.status) && <Button size="sm" variant="ghost" onClick={() => onEdit(a.id)}>Reschedule</Button>}</td>
        </tr>
      ))}
    </Table>
  );
}

function Timeline({ patientId }: { patientId: string }) {
  const { role } = useSession();
  const db = useDb((d) => d);
  const clinical = new Set(["Case Sheet", "Prescription", "Attachment", "Consent", "Treatment Plan"]);
  const events = [
    ...db.audit.filter((a) => a.patientId === patientId && (role === "doctor" || !clinical.has(a.entity))).map((a) => ({ at: a.at, title: `${a.entity}`, text: a.detail, who: a.user })),
    ...db.visits.filter((v) => v.patientId === patientId).map((v) => ({ at: new Date(`${v.date}T09:00:00+05:30`).toISOString(), title: `Visit ${v.visitNo}`, text: "Visit opened under the same OP Number", who: "" })),
    ...db.appointments.filter((a) => a.patientId === patientId && a.status === "Completed").map((a) => ({ at: new Date(`${a.date}T${a.time}:00+05:30`).toISOString(), title: "Appointment completed", text: a.purpose, who: "" })),
    ...db.invoices.filter((i) => i.patientId === patientId).flatMap((i) => i.payments.map((p) => ({ at: new Date(`${p.date}T12:00:00+05:30`).toISOString(), title: "Payment received", text: `${money(p.amount)} · ${p.mode} · ${i.number}`, who: "" }))),
  ].sort((a, b) => b.at.localeCompare(a.at));
  return (
    <ol className="relative ml-3 border-l-2 border-line">
      {events.map((e, i) => (
        <li key={i} className="mb-5 ml-5">
          <span className="absolute -left-[7px] mt-1.5 h-3 w-3 rounded-full border-2 border-card bg-primary" />
          <p className="text-[12px] text-muted">{fmtDateTime(e.at)}{e.who ? ` · ${e.who}` : ""}</p>
          <p className="text-[14px] font-semibold">{e.title}</p>
          <p className="text-[13px] text-muted">{e.text}</p>
        </li>
      ))}
      {!events.length && <li className="ml-5 text-muted">No events yet.</li>}
    </ol>
  );
}
