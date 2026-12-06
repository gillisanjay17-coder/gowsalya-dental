import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  CalendarCheck2, UserPlus, IndianRupee, Wallet, ClipboardList, ListChecks, Calculator, Pill, CalendarDays, Receipt, FlaskConical, FileBarChart2,
  ChevronRight, LogIn, Armchair, CheckCheck, UserX, CalendarPlus, Ticket, ScanFace,
} from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button, Card, CardHeader, Chip, EmptyState, Select, Table } from "@/components/ui";
import { AiCard, AlertBadges, ApptStatusChip, DateStrip, DotMatrixChart, Donut, KpiCard, PatientLine, WorkflowStepper } from "@/components/signature";
import { ToothChart, ToothThumb } from "@/components/dental/ToothChart";
import { BookingModal, type BookingDefaults } from "@/components/patient/Booking";
import { mutate, toast, useDb, useSession } from "@/lib/store";
import { activePlan, invoiceTotals, latestCaseSheet, patientAlerts, planProgress, workflow } from "@/lib/clinic";
import { FINDINGS, FINDING_ORDER } from "@/lib/dental";
import type { ApptStatus, DB, FindingType, ToothFinding } from "@/lib/types";
import { DOW, addDays, cn, fmtDate, fmtTime, money0, nowTimeHM, startOfWeek, todayISO, weekday } from "@/lib/utils";

type Period = "Today" | "Weekly" | "Monthly";

function range(period: Period, t: string): [string, string] {
  if (period === "Today") return [t, t];
  if (period === "Weekly") return [startOfWeek(t), addDays(startOfWeek(t), 6)];
  return [`${t.slice(0, 8)}01`, t];
}
function prevRange([a, b]: [string, string], period: Period): [string, string] {
  const len = period === "Today" ? 7 : period === "Weekly" ? 7 : 30; // compare with same weekday last week for "Today"
  return [addDays(a, -len), addDays(b, -len)];
}
// No baseline (previous period was zero) → no trend chip rather than a misleading "+100%".
const pct = (cur: number, prev: number) => (prev ? ((cur - prev) / prev) * 100 : undefined);

function collected(db: DB, [a, b]: [string, string]) {
  return db.invoices.flatMap((i) => i.payments).filter((p) => p.date >= a && p.date <= b).reduce((s, p) => s + p.amount, 0);
}

export function Dashboard() {
  const db = useDb((d) => d);
  const { role, user } = useSession();
  const nav = useNavigate();
  const doc = role === "doctor";
  const t = todayISO();
  const [period, setPeriod] = useState<Period>("Today");
  const [day, setDay] = useState(t);
  const [booking, setBooking] = useState<BookingDefaults | null>(null);
  const r = range(period, t);
  const pr = prevRange(r, period);

  const todays = db.appointments.filter((a) => a.date === t && !a.deletedAt && !["Cancelled", "Rescheduled"].includes(a.status)).sort((a, b) => a.time.localeCompare(b.time));
  const left = todays.filter((a) => ["Scheduled", "Confirmed", "Checked-in", "In Chair"].includes(a.status)).length;
  const unpaid = db.invoices.filter((i) => !i.cancelled && invoiceTotals(i).balance > 0);
  const awaiting = db.estimates.filter((e) => e.status === "Draft" || e.status === "Shared");
  const dues = unpaid.reduce((s, i) => s + invoiceTotals(i).balance, 0);
  const inRange = (d: string, [a, b]: [string, string]) => d >= a && d <= b;
  const apptsIn = (rg: [string, string]) => db.appointments.filter((a) => inRange(a.date, rg) && !["Cancelled", "Rescheduled"].includes(a.status)).length;
  const regsIn = (rg: [string, string]) => db.patients.filter((p) => inRange(p.registeredAt, rg)).length;
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(t, i - 6));
  const spark = {
    appts: last7.map((d) => db.appointments.filter((a) => a.date === d).length),
    regs: Array.from({ length: 7 }, (_, i) => db.patients.filter((p) => inRange(p.registeredAt, [addDays(t, -6 * (7 - i)), addDays(t, -6 * (6 - i))])).length),
    coll: last7.map((d) => collected(db, [d, d])),
    dues: last7.map((d) => db.invoices.filter((i) => !i.cancelled && i.date <= d).reduce((s, i) => s + Math.max(0, invoiceTotals(i).grand - i.payments.filter((p) => p.date <= d).reduce((a, p) => a + p.amount, 0)), 0)),
  };

  const hour = Number(nowTimeHM().slice(0, 2));
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";
  const periodWord = period === "Today" ? "today" : period === "Weekly" ? "this week" : "this month";

  // Workflow tiles
  const incomplete = db.patients.filter((p) => { const cs = latestCaseSheet(db, p.id); return cs && Object.values(cs.steps).some((v) => !v); }).length;
  const plansInProgress = db.patients.filter((p) => { const pl = activePlan(db, p.id); const g = planProgress(pl); return g.total && g.completed < g.total; }).length;
  const rxToday = db.prescriptions.filter((x) => x.date === t).length;
  const labDue = db.labOrders.filter((l) => l.status !== "Fitted" && l.dueDate <= addDays(t, 7)).length;
  const tiles = [
    { label: "Case Sheets incomplete", n: incomplete, icon: ClipboardList, to: "/case-sheets", hide: false },
    { label: "Treatment Plans in progress", n: plansInProgress, icon: ListChecks, to: "/treatment-plans", hide: false },
    { label: "Cost Estimations awaiting approval", n: awaiting.length, icon: Calculator, to: "/cost-estimation", hide: false },
    { label: "Medicine (Tablet) prescriptions issued today", n: rxToday, icon: Pill, to: "/medicine", hide: !doc },
    { label: "Appointments today", n: todays.length, icon: CalendarDays, to: "/appointments", hide: false },
    { label: "Bills unpaid / partially paid", n: unpaid.length, icon: Receipt, to: "/billing", hide: false },
  ];

  // Patient visits this week (new vs returning)
  const wk = startOfWeek(t);
  const visitData = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(wk, i);
    const ap = db.appointments.filter((a) => a.date === d && !["Cancelled", "Rescheduled", "No-show"].includes(a.status));
    const isNew = (pid: string) => db.patients.find((p) => p.id === pid)?.registeredAt === d;
    const n = ap.filter((a) => isNew(a.patientId)).length;
    return { label: DOW[weekday(d)], a: n, b: ap.length - n };
  });
  const totalVisits = visitData.reduce((s, d) => s + d.a + (d.b ?? 0), 0);

  // Common findings this week
  const weekPatients = [...new Set(db.appointments.filter((a) => a.date >= addDays(t, -6) && a.date <= addDays(t, 6)).map((a) => a.patientId))];
  const agg = useMemo(() => {
    const perTooth = new Map<number, Map<FindingType, number>>();
    const byType = new Map<FindingType, number>();
    for (const pid of weekPatients) {
      const cs = latestCaseSheet(db, pid);
      if (!cs || cs.exam.dentition !== "permanent") continue;
      for (const [tt, fs] of Object.entries(cs.exam.findings)) {
        // ignore fully edentulous charts so they don't dominate
        if (Object.keys(cs.exam.findings).length > 20) continue;
        for (const f of fs) {
          byType.set(f.type, (byType.get(f.type) || 0) + 1);
          const m = perTooth.get(Number(tt)) || new Map();
          m.set(f.type, (m.get(f.type) || 0) + 1);
          perTooth.set(Number(tt), m);
        }
      }
    }
    const findings: Record<string, ToothFinding[]> = {};
    const top: { t: number; type: FindingType; n: number }[] = [];
    perTooth.forEach((m, tooth) => {
      const [type, n] = [...m.entries()].sort((a, b) => b[1] - a[1])[0];
      findings[String(tooth)] = [{ type: type === "missing" ? "missing" : type }];
      top.push({ t: tooth, type, n: [...m.values()].reduce((a, b) => a + b, 0) });
    });
    return { findings, byType: [...byType.entries()].sort((a, b) => b[1] - a[1]), top: top.sort((a, b) => b.n - a.n).slice(0, 5) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db]);

  // Treatment mix
  const mixGroups: [string, RegExp, string][] = [["RCT", /RCT|Pulpectomy/, "#07767B"], ["Fillings", /Filling|Sealant/, "#5B8DEF"], ["Extractions", /Extraction/, "#F17A9B"], ["Scaling", /Scaling/, "#5DC19E"], ["Crowns", /Crown|Bridge|Post/, "#E9B949"], ["Ortho", /Braces|Aligners/, "#9B7BF7"]];
  const items = db.plans.filter((p) => p.selected).flatMap((p) => p.items).map((i) => db.procedures.find((x) => x.id === i.procedureId)?.name || "");
  const mix = mixGroups.map(([name, re, color]) => ({ name, value: items.filter((n) => re.test(n)).length, color }));
  const mixTotal = mix.reduce((a, b) => a + b.value, 0);

  const dayAppts = db.appointments.filter((a) => a.date === day && !["Cancelled", "Rescheduled"].includes(a.status)).sort((a, b) => a.time.localeCompare(b.time));
  const counts = Object.fromEntries(Array.from({ length: 30 }, (_, i) => addDays(t, i - 15)).map((d) => [d, db.appointments.filter((a) => a.date === d && !["Cancelled", "Rescheduled"].includes(a.status)).length]));

  const setStatus = (id: string, s: ApptStatus) => {
    const a = db.appointments.find((x) => x.id === id)!;
    mutate((d) => { d.appointments.find((x) => x.id === id)!.status = s; }, { action: "update", entity: "Appointment", detail: `${a.purpose} → ${s}`, patientId: a.patientId });
    toast(`${db.patients.find((p) => p.id === a.patientId)?.name}: ${s}`);
  };

  const othersNotes = db.patients
    .map((p) => ({ p, cs: latestCaseSheet(db, p.id) }))
    .filter((x) => x.cs?.medical.conditions.others.yes && todays.some((a) => a.patientId === x.p.id));

  return (
    <div>
      <PageHeader
        title={`${greet}, ${doc ? user : "Reception"}`}
        subtitle={`${left} appointments left · ${unpaid.length} bills pending · ${awaiting.length} estimate${awaiting.length === 1 ? "" : "s"} awaiting approval`}
        actions={
          <>
            {doc && <Link to="/reports"><Button variant="secondary" icon={FileBarChart2}>Generate Report</Button></Link>}
            <Select aria-label="Period" className="w-[130px]" value={period} onChange={(e) => setPeriod(e.target.value as Period)} options={["Today", "Weekly", "Monthly"]} />
          </>
        }
      />

      {/* Row 1 — KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard tint="blue" icon={CalendarCheck2} label={period === "Today" ? "Today's Appointments" : `Appointments (${periodWord})`} value={apptsIn(r)} trend={pct(apptsIn(r), apptsIn(pr))} trendLabel={period === "Today" ? `${left} still to be seen` : undefined} data={spark.appts} to="/appointments" />
        <KpiCard tint="lavender" icon={UserPlus} label={`New OP Registrations (${periodWord})`} value={regsIn(r)} trend={pct(regsIn(r), regsIn(pr))} data={spark.regs} to="/patients" delay={40} />
        <KpiCard tint="rose" icon={IndianRupee} label={period === "Today" ? "Today's Collection (₹)" : `Collection (${periodWord})`} value={money0(collected(db, r))} trend={pct(collected(db, r), collected(db, pr))} data={spark.coll} to="/billing" delay={80} />
        <KpiCard tint="butter" icon={Wallet} label="Pending Dues (₹)" value={money0(dues)} trendLabel={`${unpaid.length} bills`} data={spark.dues} to="/billing" delay={120} />
      </div>

      {/* Row 2 — Doctor's workflow tiles */}
      <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.filter((x) => !x.hide).map((x, i) => (
          <Link key={x.label} to={x.to} className="card group flex flex-col gap-2 p-4 transition-colors hover:border-primary/40 fade-up" style={{ animationDelay: `${i * 30}ms` }}>
            <div className="flex items-center justify-between">
              <span className="grid h-9 w-9 place-items-center rounded-[10px] bg-primary-soft text-primary"><x.icon className="h-[18px] w-[18px]" aria-hidden /></span>
              <ChevronRight className="h-4 w-4 text-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
            </div>
            <span className="tnum text-[26px] font-semibold leading-none">{x.n}</span>
            <span className="text-[12.5px] font-medium leading-snug text-muted">{x.label}</span>
          </Link>
        ))}
      </div>
      {db.settings.modules.labWork && labDue > 0 && (
        <Link to="/lab" className="mt-3 inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-[12.5px] font-semibold text-muted hover:text-primary">
          <FlaskConical className="h-4 w-4" /> Lab work due this week: <span className="tnum text-fg">{labDue}</span> <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      )}
      {othersNotes.length > 0 && (
        <div className="mt-3 rounded-[16px] border border-warn-line/40 bg-warn-bg px-4 py-3 text-[13px] fade-up">
          <p className="font-semibold text-warn">“Others” medical notes — patients in today's queue</p>
          <ul className="mt-1 space-y-0.5">{othersNotes.map(({ p, cs }) => <li key={p.id}><Link to={`/patients/${p.id}`} className="font-semibold underline">{p.name}</Link> ({p.opNumber}): {cs!.medical.conditions.others.note}</li>)}</ul>
        </div>
      )}

      {/* Row 3 */}
      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2" delay={60}>
          <CardHeader title="Patient Visits" subtitle={`This week · ${totalVisits} visits`} action={<Chip tone="green">Mon – Sun</Chip>} />
          <DotMatrixChart data={visitData} activeIndex={(weekday(t) + 6) % 7} series={["New", "Returning"]} rows={10} height={220} />
        </Card>
        <Card delay={90}>
          <CardHeader icon={ScanFace} title="Common findings" subtitle={`Across ${weekPatients.length} patients seen this week`} />
          {agg.top.length ? (
            <>
              <ToothChart exam={{ dentition: "permanent", findings: agg.findings }} compact showLegend={false} />
              <div className="mt-1 flex flex-wrap gap-1.5">
                {agg.byType.slice(0, 4).map(([k, n]) => <Chip key={k} tone="neutral"><span className="h-2 w-2 rounded-full" style={{ background: FINDINGS[k].color }} />{FINDINGS[k].label.replace("Decayed / ", "")} · {n}</Chip>)}
              </div>
              <div className="mt-3 flex justify-between border-t border-line pt-3">
                {agg.top.map((x) => <ToothThumb key={x.t} t={x.t} type={x.type} label={`#${x.t}`} />)}
              </div>
            </>
          ) : <p className="text-[13px] text-muted">No examinations this week.</p>}
        </Card>
      </div>

      {/* Row 4 */}
      <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Card delay={120}>
          <CardHeader title="Treatment Mix" subtitle="Active treatment plans" />
          <Donut segments={mix} center={mixTotal} sub="procedures" />
          <ul className="mt-4 grid grid-cols-3 gap-2">
            {mix.map((m) => (
              <li key={m.name} className="rounded-[12px] bg-subtle px-2.5 py-2">
                <span className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted"><span className="h-2 w-2 rounded-full" style={{ background: m.color }} />{m.name}</span>
                <span className="tnum text-[15px] font-semibold">{mixTotal ? Math.round((m.value / mixTotal) * 100) : 0}%</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card delay={150}>
          <CardHeader title="Appointment planner" action={<Button size="sm" variant="soft" icon={CalendarPlus} onClick={() => setBooking({ date: day })}>Book</Button>} />
          <DateStrip value={day} onChange={setDay} counts={counts} />
          <ul className="mt-4 max-h-[260px] space-y-1 overflow-y-auto scrollbar-thin pr-1">
            {dayAppts.map((a) => {
              const p = db.patients.find((x) => x.id === a.patientId)!;
              return (
                <li key={a.id}>
                  <button onClick={() => nav(`/patients/${p.id}`)} className="flex w-full items-center gap-3 rounded-[12px] px-2 py-2 text-left hover:bg-subtle">
                    <span className="tnum w-[62px] shrink-0 text-[12.5px] font-semibold text-muted">{fmtTime(a.time)}</span>
                    <PatientLine name={p.name} op={a.purpose} />
                    <span className="ml-auto"><ApptStatusChip s={a.status} /></span>
                  </button>
                </li>
              );
            })}
            {!dayAppts.length && <li><EmptyState icon={CalendarDays} title={`No appointments on ${fmtDate(day)}`} action={<Button size="sm" onClick={() => setBooking({ date: day })}>Book one</Button>} /></li>}
          </ul>
        </Card>
        <AiCard className="lg:col-span-2 xl:col-span-1" title="Hello Doctor, how can I help today?" prompts={doc ? ["Today's schedule", "Pending dues", "Summarize Lakshmi R"] : ["Today's schedule", "Pending dues"]} onAsk={(q) => nav(`/ai?q=${encodeURIComponent(q)}`)} />
      </div>

      {/* Today's queue */}
      <Card className="mt-4" delay={180}>
        <CardHeader
          title="Today's Queue"
          subtitle={`${fmtDate(t)} · ${todays.length} patients · token order`}
          action={
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" icon={Ticket} onClick={() => setBooking({ walkIn: true })}>Walk-in token</Button>
              <Button size="sm" icon={CalendarPlus} onClick={() => setBooking({})}>Book</Button>
            </div>
          }
        />
        {todays.length ? (
          <Table head={["Token", "Time", "Patient · OP Number", "Chief Complaint", "Medical alerts", "Workflow", "Status", "Actions"]}>
            {todays.map((a, i) => {
              const p = db.patients.find((x) => x.id === a.patientId)!;
              const cs = latestCaseSheet(db, p.id);
              return (
                <tr key={a.id} className="cursor-pointer hover:bg-subtle/60" onClick={() => nav(`/patients/${p.id}`)}>
                  <td><span className="tnum grid h-8 w-8 place-items-center rounded-full bg-subtle text-[12.5px] font-bold">{a.token ?? i + 1}</span></td>
                  <td className="tnum whitespace-nowrap font-semibold">{fmtTime(a.time)}</td>
                  <td><PatientLine name={p.name} op={p.opNumber} sub={a.walkIn ? "Walk-in" : undefined} /></td>
                  <td className="max-w-[220px]"><p className="line-clamp-2 text-[13px]">{cs?.dental.chiefComplaint || a.purpose}</p></td>
                  <td className="max-w-[200px]"><AlertBadges alerts={patientAlerts(db, p.id)} size="sm" max={2} /></td>
                  <td><WorkflowStepper mini state={workflow(db, p.id)} patientId={p.id} /></td>
                  <td><ApptStatusChip s={a.status} /></td>
                  <td onClick={(e) => e.stopPropagation()}>
                    <div className="flex gap-1">
                      {(a.status === "Scheduled" || a.status === "Confirmed") && <Button size="sm" variant="secondary" icon={LogIn} onClick={() => setStatus(a.id, "Checked-in")}>Check in</Button>}
                      {a.status === "Checked-in" && <Button size="sm" variant="soft" icon={Armchair} onClick={() => setStatus(a.id, "In Chair")}>In Chair</Button>}
                      {a.status === "In Chair" && <Button size="sm" icon={CheckCheck} onClick={() => setStatus(a.id, "Completed")}>Complete</Button>}
                      {(a.status === "Scheduled" || a.status === "Confirmed") && <Button size="sm" variant="ghost" icon={UserX} aria-label="Mark no-show" title="No-show" onClick={() => setStatus(a.id, "No-show")} />}
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        ) : (
          <EmptyState icon={CalendarDays} title="No appointments today" text="Book one or add a walk-in token." action={<Button size="sm" onClick={() => setBooking({})}>Book one</Button>} />
        )}
      </Card>
      <BookingModal open={!!booking} onClose={() => setBooking(null)} defaults={booking ?? undefined} />
      <p className={cn("mt-4 text-center text-[12px] text-muted")}>All dates DD/MM/YYYY · Asia/Kolkata</p>
    </div>
  );
}

export { FINDING_ORDER };
