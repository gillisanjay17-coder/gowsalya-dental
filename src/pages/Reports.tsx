import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { Download, FileSpreadsheet, Lock, Printer } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button, Card, CardHeader, Chip, Input, Select, Table } from "@/components/ui";
import { DotMatrixChart, Donut, PatientLine } from "@/components/signature";
import { getDb, mutate, toast, useDb } from "@/lib/store";
import { invoiceTotals } from "@/lib/clinic";
import type { PayMode, Procedure } from "@/lib/types";
import { DOW, addDays, cn, diffDays, downloadFile, fmtDate, fmtDateTime, money, money0, toCSV, toMin, toXLS, todayISO, weekday } from "@/lib/utils";

type Range = "This month" | "Last 30 days" | "This year";
const CAT_COLORS: Record<string, string> = { Endodontic: "#07767B", Restorative: "#5B8DEF", Prosthetic: "#E9B949", Surgical: "#F17A9B", Orthodontic: "#9B7BF7", Preventive: "#5DC19E", Diagnostic: "#9CA3AF", Cosmetic: "#C59A4A", Pedodontic: "#16A34A", Other: "#7A827F" };

function UnderlineKpi({ label, value, sub, pct, color }: { label: string; value: string; sub: string; pct: number; color: string }) {
  return (
    <div className="card p-5 fade-up">
      <p className="text-[13px] font-semibold text-muted">{label}</p>
      <p className="tnum mt-2 text-[30px] font-semibold leading-none">{value}</p>
      <p className="mt-1 text-[12px] text-muted">{sub}</p>
      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(4, pct))}%`, background: color }} /></div>
    </div>
  );
}

export function ReportsPage() {
  const db = useDb((d) => d);
  const t = todayISO();
  const [range, setRange] = useState<Range>("This month");
  const [cat, setCat] = useState("All");
  const [closeDay, setCloseDay] = useState(t);
  const [from, to] = range === "This month" ? [`${t.slice(0, 8)}01`, t] : range === "Last 30 days" ? [addDays(t, -29), t] : [`${t.slice(0, 4)}-01-01`, t];
  const inR = (d: string) => d >= from && d <= to;

  const data = useMemo(() => {
    const procByName = new Map<string, Procedure>(db.procedures.map((p) => [p.name, p]));
    const invs = db.invoices.filter((i) => !i.cancelled);
    const pays = invs.flatMap((i) => i.payments.map((p) => ({ ...p, inv: i })));
    const revenue = pays.filter((p) => inR(p.date)).reduce((a, p) => a + p.amount, 0);
    const appts = db.appointments.filter((a) => inR(a.date) && !["Cancelled", "Rescheduled"].includes(a.status));
    const completed = appts.filter((a) => a.status === "Completed");
    const noShow = appts.filter((a) => a.status === "No-show").length;
    // chair utilisation: booked minutes / open minutes
    const s = db.settings;
    const openPerDay = toMin(s.hours.end) - toMin(s.hours.start) - (toMin(s.hours.lunchEnd) - toMin(s.hours.lunchStart));
    let openDays = 0;
    for (let d = from; d <= to; d = addDays(d, 1)) if (!(s.sundayOff && weekday(d) === 0) && !s.holidays.some((h) => h.date === d)) openDays++;
    const booked = appts.filter((a) => a.status !== "No-show").reduce((x, a) => x + a.duration, 0);
    const util = openDays ? (booked / (openDays * openPerDay)) * 100 : 0;
    const avgDur = completed.length ? completed.reduce((x, a) => x + a.duration, 0) / completed.length : 0;

    // billed by category (line level) within range
    const lines = invs.filter((i) => inR(i.date)).flatMap((i) => i.items.map((l) => ({ ...l, date: i.date, cat: procByName.get(l.description)?.category ?? (l.description === "Consultation" ? "Diagnostic" : "Other") })));
    const cats = [...new Set(lines.map((l) => l.cat))];
    const days = Math.max(1, diffDays(to, from) + 1);
    const buckets = Math.min(12, days);
    const step = Math.ceil(days / buckets);
    const catRows = cats
      .map((c) => {
        const ls = lines.filter((l) => l.cat === c);
        const total = ls.reduce((a, l) => a + l.qty * l.unitPrice - l.discount, 0);
        const series = Array.from({ length: buckets }, (_, i) => {
          const a = addDays(from, i * step), b = addDays(a, step - 1);
          return ls.filter((l) => l.date >= a && l.date <= b).reduce((x, l) => x + l.qty * l.unitPrice - l.discount, 0);
        });
        return { c, total, series };
      })
      .sort((a, b) => b.total - a.total);

    // procedure performance (from treatment plans + invoices)
    const allItems = db.plans.filter((p) => p.selected).flatMap((p) => p.items);
    const perf = db.procedures
      .map((p) => {
        const its = allItems.filter((i) => i.procedureId === p.id);
        const rev = invs.flatMap((i) => i.items).filter((l) => l.description === p.name).reduce((a, l) => a + l.qty * l.unitPrice - l.discount, 0);
        return { p, count: its.length, done: its.filter((i) => i.status === "Completed").length, rev };
      })
      .filter((r) => r.count || r.rev)
      .sort((a, b) => b.rev - a.rev);

    // weekday distribution
    const byDow = [1, 2, 3, 4, 5, 6, 0].map((wd) => ({ label: DOW[wd], a: appts.filter((a) => weekday(a.date) === wd).length }));

    const dues = invs.map((i) => ({ i, t: invoiceTotals(i), p: db.patients.find((x) => x.id === i.patientId)! })).filter((r) => r.t.balance > 0).sort((a, b) => b.t.balance - a.t.balance);
    return { revenue, appts, completed, noShow, util, avgDur, catRows, perf, byDow, dues, pays };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, from, to]);

  const closing = data.pays.filter((p) => p.date === closeDay);
  const modes: PayMode[] = ["Cash", "UPI", "Card", "Bank Transfer"];
  const byMode = modes.map((m) => ({ m, v: closing.filter((p) => p.mode === m).reduce((a, p) => a + p.amount, 0), n: closing.filter((p) => p.mode === m).length }));
  const closedEntry = db.audit.find((a) => a.entity === "Day-end closing" && a.detail.includes(fmtDate(closeDay)));
  const rows = cat === "All" ? data.catRows : data.catRows.filter((r) => r.c === cat);
  const catTotal = rows.reduce((a, r) => a + r.total, 0);

  const exportRows = (): (string | number)[][] => [
    ["Report", `Gowsalya Dental Care · ${fmtDate(from)} – ${fmtDate(to)}`],
    ["Revenue (collected)", data.revenue],
    ["Appointments", data.appts.length],
    ["Chair utilization %", Math.round(data.util)],
    ["No-show rate %", data.appts.length ? Math.round((data.noShow / data.appts.length) * 100) : 0],
    [],
    ["Procedure", "Count", "Completed", "Completion %", "Revenue billed"],
    ...data.perf.map((r) => [r.p.name, r.count, r.done, r.count ? Math.round((r.done / r.count) * 100) : 0, r.rev]),
    [],
    ["Outstanding dues — Invoice", "OP Number", "Patient", "Balance"],
    ...data.dues.map((r) => [r.i.number, r.p.opNumber, r.p.name, r.t.balance]),
  ];

  return (
    <div>
      <PageHeader
        crumbs={[{ label: "Clinic" }, { label: "Reports" }]}
        title="Report"
        subtitle={`${fmtDate(from)} – ${fmtDate(to)}`}
        actions={
          <>
            <Button variant="secondary" icon={Download} onClick={() => downloadFile(`gdc-report-${t}.csv`, toCSV(exportRows()))}>CSV</Button>
            <Button variant="secondary" icon={FileSpreadsheet} onClick={() => downloadFile(`gdc-report-${t}.xls`, toXLS(exportRows(), "Report"), "application/vnd.ms-excel")}>Excel</Button>
            <Select aria-label="Range" className="w-[150px]" value={range} onChange={(e) => setRange(e.target.value as Range)} options={["This month", "Last 30 days", "This year"]} />
          </>
        }
      />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <UnderlineKpi label="Revenue (₹)" value={money0(data.revenue)} sub={`${data.pays.filter((p) => inR(p.date)).length} payments collected`} pct={70} color="#07767B" />
        <UnderlineKpi label="Chair utilization" value={`${Math.round(data.util)}%`} sub="Booked minutes / open chair minutes" pct={data.util} color="#5DC19E" />
        <UnderlineKpi label="Appointments" value={String(data.appts.length)} sub={`${data.completed.length} completed · ${data.noShow} no-show`} pct={data.appts.length ? (data.completed.length / data.appts.length) * 100 : 0} color="#5B8DEF" />
        <UnderlineKpi label="Avg. treatment duration" value={`${Math.round(data.avgDur)} min`} sub="Completed appointments" pct={(data.avgDur / 60) * 100} color="#E9B949" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <CardHeader title="Total Revenue" subtitle="Billed by treatment category" action={<span className="tnum text-[22px] font-semibold">{money0(catTotal)}</span>} />
          <div className="mb-3 flex flex-wrap gap-1.5">
            {["All", ...data.catRows.map((r) => r.c)].map((c) => <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={cn("min-h-[34px] rounded-full border px-3 text-[12.5px] font-semibold", cat === c ? "border-primary bg-primary text-white" : "border-line hover:border-primary/40")}>{c}</button>)}
          </div>
          <ul className="divide-y divide-line">
            {rows.map((r) => (
              <li key={r.c} className="grid grid-cols-[1fr_120px_110px] items-center gap-3 py-2.5">
                <span className="flex items-center gap-2 text-[13.5px] font-semibold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: CAT_COLORS[r.c] || "#999" }} />{r.c}</span>
                <span className="h-9" aria-hidden>
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={r.series.map((v, i) => ({ i, v }))}><Area type="monotone" dataKey="v" stroke={CAT_COLORS[r.c] || "#999"} fill={CAT_COLORS[r.c] || "#999"} fillOpacity={0.15} strokeWidth={2} isAnimationActive={false} /></AreaChart>
                  </ResponsiveContainer>
                </span>
                <span className="tnum text-right text-[14px] font-semibold">{money0(r.total)}</span>
              </li>
            ))}
            {!rows.length && <li className="py-6 text-center text-[13px] text-muted">No bills in this period.</li>}
          </ul>
        </Card>
        <Card>
          <CardHeader title="Appointments by Weekday" />
          <DotMatrixChart data={data.byDow} activeIndex={data.byDow.reduce((m, d, i, a) => (d.a > a[m].a ? i : m), 0)} rows={8} height={190} />
          <div className="mt-5 flex items-center justify-between rounded-[14px] bg-subtle px-4 py-3">
            <span className="text-[13px] font-semibold">No-show rate</span>
            <span className={cn("tnum text-[18px] font-semibold", data.appts.length && data.noShow / data.appts.length > 0.1 ? "text-down" : "text-up")}>{data.appts.length ? Math.round((data.noShow / data.appts.length) * 100) : 0}%</span>
          </div>
        </Card>
      </div>

      <Card className="mt-4">
        <CardHeader title="Procedure Performance" subtitle="Active treatment plans and billed revenue" />
        <Table head={["Procedure", "Category", "Count", "Completion", "Revenue billed"]}>
          {data.perf.map((r) => {
            const pc = r.count ? Math.round((r.done / r.count) * 100) : 0;
            return (
              <tr key={r.p.id}>
                <td className="font-semibold">{r.p.name}</td>
                <td><Chip tone="neutral"><span className="h-2 w-2 rounded-full" style={{ background: CAT_COLORS[r.p.category] }} />{r.p.category}</Chip></td>
                <td className="tnum">{r.count}</td>
                <td className="w-[240px]"><div className="flex items-center gap-2"><div className="h-2 flex-1 overflow-hidden rounded-full bg-subtle"><div className="h-full rounded-full bg-secondary" style={{ width: `${pc}%` }} /></div><span className="tnum w-10 text-right text-[12.5px] font-semibold">{pc}%</span></div></td>
                <td className="tnum font-semibold">{money(r.rev)}</td>
              </tr>
            );
          })}
        </Table>
      </Card>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader
            title="Daily collection by payment mode"
            subtitle="Day-end closing"
            action={<Input type="date" className="h-9 w-[160px]" aria-label="Closing date" value={closeDay} max={t} onChange={(e) => setCloseDay(e.target.value)} />}
          />
          <div className="grid gap-4 sm:grid-cols-[170px_1fr]">
            <Donut size={160} thickness={20} segments={byMode.map((x, i) => ({ name: x.m, value: x.v, color: ["#5DC19E", "#07767B", "#5B8DEF", "#E9B949"][i] }))} center={money0(byMode.reduce((a, x) => a + x.v, 0)).replace("₹", "₹ ")} sub={fmtDate(closeDay)} />
            <ul className="divide-y divide-line">
              {byMode.map((x, i) => (
                <li key={x.m} className="flex items-center justify-between py-2.5 text-[13.5px]">
                  <span className="flex items-center gap-2 font-semibold"><span className="h-2.5 w-2.5 rounded-full" style={{ background: ["#5DC19E", "#07767B", "#5B8DEF", "#E9B949"][i] }} />{x.m} <span className="font-normal text-muted">· {x.n}</span></span>
                  <span className="tnum font-semibold">{money(x.v)}</span>
                </li>
              ))}
              <li className="flex items-center justify-between py-2.5 text-[14px] font-semibold"><span>Total</span><span className="tnum">{money(byMode.reduce((a, x) => a + x.v, 0))}</span></li>
            </ul>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {closedEntry ? (
              <Chip tone="green" icon={Lock}>Closed by {closedEntry.user} · {fmtDateTime(closedEntry.at)}</Chip>
            ) : (
              <Button icon={Lock} onClick={() => { mutate(() => {}, { action: "create", entity: "Day-end closing", detail: `${fmtDate(closeDay)} · ${byMode.map((x) => `${x.m} ${money(x.v)}`).join(" · ")} · Total ${money(byMode.reduce((a, x) => a + x.v, 0))}` }); toast("Day closed and recorded in the audit log"); }}>Close day</Button>
            )}
            <Button variant="secondary" icon={Printer} onClick={() => window.print()}>Print</Button>
          </div>
        </Card>
        <Card>
          <CardHeader title="Outstanding dues" subtitle={`${data.dues.length} bills · ${money0(data.dues.reduce((a, r) => a + r.t.balance, 0))}`} />
          <ul className="divide-y divide-line">
            {data.dues.map((r) => (
              <li key={r.i.id} className="flex items-center gap-3 py-2.5">
                <Link to={`/patients/${r.p.id}?tab=bills`} className="min-w-0 flex-1"><PatientLine name={r.p.name} op={`${r.p.opNumber} · ${r.i.number} · ${fmtDate(r.i.date)}`} /></Link>
                <span className="tnum font-semibold text-down">{money(r.t.balance)}</span>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <p className="mt-4 text-[12px] text-muted">Data snapshot from {getDb().patients.length} patients.</p>
    </div>
  );
}
