import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Calculator, ClipboardList, Download, IndianRupee, ListChecks, Plus, Receipt, Search } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button, Card, CardHeader, Chip, EmptyState, Input, Modal, Segmented, Table } from "@/components/ui";
import { AlertBadges, EstimateStatusChip, InvoiceStatusChip, KpiCard, PatientLine, ProgressRow } from "@/components/signature";
import { InvoiceEditor, PaymentModal } from "@/components/patient/Bills";
import { PatientPicker } from "@/components/patient/Booking";
import { useDb, useSession } from "@/lib/store";
import { activePlan, estimateTotals, invoiceTotals, latestCaseSheet, patientAlerts, planProgress } from "@/lib/clinic";
import type { EstimateStatus, InvoiceStatus } from "@/lib/types";
import { cn, downloadFile, fmtDate, money, money0, toCSV, todayISO } from "@/lib/utils";

const STEP_LABELS = ["Patient Details", "Past Medical History", "Dental History", "Clinical Examination", "Provisional Diagnosis"];

function PickPatientThen({ open, onClose, title, onPick }: { open: boolean; onClose: () => void; title: string; onPick: (id: string) => void }) {
  return (
    <Modal open={open} onClose={onClose} title={title} subtitle="Search by OP Number, name or phone" width={560}>
      <PatientPicker value={null} onChange={(id) => id && onPick(id)} />
    </Modal>
  );
}

/* ---------------- Case Sheets ---------------- */
export function CaseSheetsPage() {
  const db = useDb((d) => d);
  const nav = useNavigate();
  const { role } = useSession();
  const [filter, setFilter] = useState<"All" | "Incomplete" | "Complete">("Incomplete");
  const rows = db.patients
    .map((p) => ({ p, cs: latestCaseSheet(db, p.id), v: db.visits.filter((v) => v.patientId === p.id).length }))
    .filter((r) => r.cs)
    .filter((r) => {
      const done = Object.values(r.cs!.steps).every(Boolean);
      return filter === "All" || (filter === "Complete" ? done : !done);
    })
    .sort((a, b) => b.cs!.updatedAt.localeCompare(a.cs!.updatedAt));
  return (
    <div>
      <PageHeader crumbs={[{ label: "Doctor's Workflow" }, { label: "Case Sheets" }]} title="Case Sheets" subtitle="Patient Details → Past Medical History → Dental History → Clinical Examination → Provisional Diagnosis" actions={<Link to="/patients/new"><Button icon={Plus}>New Patient</Button></Link>} />
      <Card>
        <CardHeader icon={ClipboardList} title={`${rows.length} case sheets`} action={<Segmented label="Filter" value={filter} onChange={setFilter} options={["Incomplete", "Complete", "All"]} />} />
        {rows.length ? (
          <Table head={["Patient", "Visit", "Steps", "Chief Complaint", "Alerts", "Last updated", ""]}>
            {rows.map(({ p, cs, v }) => {
              const done = Object.values(cs!.steps).filter(Boolean).length;
              const firstOpen = ([1, 2, 3, 4, 5] as const).find((n) => !cs!.steps[n]) ?? 5;
              return (
                <tr key={p.id} className="cursor-pointer hover:bg-subtle/60" onClick={() => nav(`/patients/${p.id}/case-sheet?step=${role === "doctor" ? firstOpen : 1}`)}>
                  <td><PatientLine name={p.name} op={p.opNumber} /></td>
                  <td className="tnum">Visit {v}</td>
                  <td>
                    <div className="flex items-center gap-1" aria-label={`${done} of 5 steps complete`}>
                      {[1, 2, 3, 4, 5].map((n) => <span key={n} title={STEP_LABELS[n - 1]} className={cn("h-2 w-6 rounded-full", cs!.steps[n as 1] ? "bg-secondary" : "bg-line")} />)}
                      <span className="tnum ml-2 text-[12.5px] font-semibold">{done}/5</span>
                    </div>
                    {done < 5 && <p className="mt-1 text-[12px] text-muted">Next: {STEP_LABELS[firstOpen - 1]}</p>}
                  </td>
                  <td className="max-w-[240px] text-[13px]">{role === "doctor" ? cs!.dental.chiefComplaint || "—" : "—"}</td>
                  <td className="max-w-[220px]"><AlertBadges alerts={patientAlerts(db, p.id)} size="sm" max={2} /></td>
                  <td className="tnum text-[13px]">{fmtDate(cs!.updatedAt.slice(0, 10))}</td>
                  <td><Button size="sm" variant="secondary">{done < 5 ? "Continue" : "Open"}</Button></td>
                </tr>
              );
            })}
          </Table>
        ) : <EmptyState icon={ClipboardList} title={filter === "Incomplete" ? "All case sheets are complete" : "No case sheets"} />}
      </Card>
    </div>
  );
}

/* ---------------- Treatment Plans ---------------- */
export function TreatmentPlansPage() {
  const db = useDb((d) => d);
  const nav = useNavigate();
  const { role } = useSession();
  const [pick, setPick] = useState(false);
  const rows = db.patients.map((p) => ({ p, plan: activePlan(db, p.id), n: db.plans.filter((x) => x.patientId === p.id).length })).filter((r) => r.plan);
  const all = rows.flatMap((r) => r.plan!.items);
  return (
    <div>
      <PageHeader crumbs={[{ label: "Doctor's Workflow" }, { label: "Treatment Plan" }]} title="Treatment Plan" subtitle="Tooth No. · Procedure · Phase · Sessions · Status (Planned → In Progress → Completed)" actions={role === "doctor" && <Button icon={Plus} onClick={() => setPick(true)}>New Treatment Plan</Button>} />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard tint="blue" icon={ListChecks} label="Planned items" value={all.filter((i) => i.status === "Planned").length} data={[3, 4, 3, 5, 6, 5, 7]} />
        <KpiCard tint="lavender" icon={ListChecks} label="In progress" value={all.filter((i) => i.status === "In Progress").length} data={[2, 3, 2, 4, 3, 4, 5]} delay={40} />
        <KpiCard tint="rose" icon={ListChecks} label="Completed" value={all.filter((i) => i.status === "Completed").length} data={[1, 2, 4, 4, 6, 7, 9]} delay={80} />
      </div>
      <Card>
        <CardHeader icon={ListChecks} title="Plans by patient" subtitle="Progress across all active plans" />
        <div className="divide-y divide-line">
          {rows.map(({ p, plan, n }) => {
            const g = planProgress(plan);
            const next = plan!.items.find((i) => i.status === "In Progress") || plan!.items.find((i) => i.status === "Planned");
            return (
              <button key={p.id} className="block w-full text-left hover:bg-subtle/60" onClick={() => nav(`/patients/${p.id}?tab=treatment-plan`)}>
                <ProgressRow
                  name={<span className="flex items-center gap-2">{p.name} <span className="tnum text-[12px] font-medium text-muted">{p.opNumber}</span>{n > 1 && <Chip>{n} plans</Chip>}</span>}
                  owner={next ? `Next: ${db.procedures.find((x) => x.id === next.procedureId)?.name}${next.tooth ? ` (${next.tooth})` : ""}` : "All done"}
                  count={`${g.completed}/${g.total}`}
                  pct={g.pct}
                  color={g.pct === 100 ? "#16A34A" : "var(--secondary)"}
                />
              </button>
            );
          })}
          {!rows.length && <EmptyState icon={ListChecks} title="No treatment plans yet" />}
        </div>
      </Card>
      <PickPatientThen open={pick} onClose={() => setPick(false)} title="New Treatment Plan — choose patient" onPick={(id) => nav(`/patients/${id}?tab=treatment-plan`)} />
    </div>
  );
}

/* ---------------- Cost Estimation ---------------- */
export function CostEstimationPage() {
  const db = useDb((d) => d);
  const nav = useNavigate();
  const { role } = useSession();
  const [f, setF] = useState<"All" | EstimateStatus>("All");
  const [pick, setPick] = useState(false);
  const list = db.estimates.filter((e) => !e.deletedAt && (f === "All" || e.status === f)).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const sum = (s: EstimateStatus) => db.estimates.filter((e) => e.status === s).reduce((a, e) => a + estimateTotals(e).grand, 0);
  return (
    <div>
      <PageHeader crumbs={[{ label: "Doctor's Workflow" }, { label: "Cost Estimation" }]} title="Cost Estimation" subtitle="Generated from the Treatment Plan · Draft → Shared → Accepted / Declined · one click to Bill" actions={role === "doctor" && <Button icon={Plus} onClick={() => setPick(true)}>New estimate</Button>} />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard tint="blue" icon={Calculator} label="Awaiting approval" value={db.estimates.filter((e) => e.status === "Draft" || e.status === "Shared").length} data={[2, 3, 2, 4, 3, 3, 4]} />
        <KpiCard tint="lavender" icon={Calculator} label="Value awaiting (₹)" value={money0(sum("Draft") + sum("Shared"))} data={[4, 5, 3, 6, 5, 7, 6]} delay={40} />
        <KpiCard tint="rose" icon={Calculator} label="Accepted value (₹)" value={money0(sum("Accepted"))} data={[3, 4, 6, 5, 7, 8, 9]} delay={80} />
        <KpiCard tint="butter" icon={Calculator} label="Acceptance rate" value={`${db.estimates.length ? Math.round((db.estimates.filter((e) => e.status === "Accepted").length / db.estimates.length) * 100) : 0}%`} data={[50, 55, 60, 58, 62, 66, 64]} delay={120} />
      </div>
      <Card>
        <CardHeader icon={Calculator} title="Estimates" action={<Segmented label="Status" value={f} onChange={setF} options={["All", "Draft", "Shared", "Accepted", "Declined"]} size="sm" />} />
        {list.length ? (
          <Table head={["Estimate", "Patient", "Date", "Valid until", "Grand Total", "Status", "Bill"]}>
            {list.map((e) => {
              const p = db.patients.find((x) => x.id === e.patientId)!;
              return (
                <tr key={e.id} className="cursor-pointer hover:bg-subtle/60" onClick={() => nav(`/patients/${p.id}?tab=cost-estimation`)}>
                  <td className="tnum font-semibold">{e.number}</td>
                  <td><PatientLine name={p.name} op={p.opNumber} /></td>
                  <td className="tnum">{fmtDate(e.date)}</td>
                  <td className={cn("tnum", e.validUntil < todayISO() && e.status !== "Accepted" && "font-semibold text-down")}>{fmtDate(e.validUntil)}</td>
                  <td className="tnum font-semibold">{money(estimateTotals(e).grand)}</td>
                  <td><EstimateStatusChip s={e.status} /></td>
                  <td>{e.invoiceId ? <Chip tone="green">Billed</Chip> : e.status === "Accepted" ? <Chip tone="amber">Ready to bill</Chip> : "—"}</td>
                </tr>
              );
            })}
          </Table>
        ) : <EmptyState icon={Calculator} title="No estimates" />}
      </Card>
      <PickPatientThen open={pick} onClose={() => setPick(false)} title="New estimate — choose patient" onPick={(id) => nav(`/patients/${id}?tab=cost-estimation`)} />
    </div>
  );
}

/* ---------------- Billing ---------------- */
export function BillingPage() {
  const db = useDb((d) => d);
  const nav = useNavigate();
  const [f, setF] = useState<"All" | InvoiceStatus>("All");
  const [q, setQ] = useState("");
  const [editor, setEditor] = useState(false);
  const [pay, setPay] = useState<string | null>(null);
  const t = todayISO();
  const rows = useMemo(
    () =>
      db.invoices
        .filter((i) => !i.deletedAt)
        .map((i) => ({ i, t: invoiceTotals(i), p: db.patients.find((x) => x.id === i.patientId)! }))
        .filter((r) => f === "All" || r.t.status === f)
        .filter((r) => !q || r.p.name.toLowerCase().includes(q.toLowerCase()) || r.i.number.toLowerCase().includes(q.toLowerCase()) || r.p.opNumber.toLowerCase().includes(q.toLowerCase()))
        .sort((a, b) => b.i.number.localeCompare(a.i.number)),
    [db, f, q],
  );
  const todayPays = db.invoices.flatMap((i) => i.payments).filter((p) => p.date === t);
  const all = db.invoices.filter((i) => !i.cancelled).map((i) => invoiceTotals(i));
  return (
    <div>
      <PageHeader crumbs={[{ label: "Doctor's Workflow" }, { label: "Bill Generation" }]} title="Bill Generation" subtitle="INV-YYYY-00001 · linked to the OP Number · part-payments, receipts and UPI QR" actions={<Button icon={Receipt} onClick={() => setEditor(true)}>New bill</Button>} />
      <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard tint="blue" icon={IndianRupee} label="Today's Collection (₹)" value={money0(todayPays.reduce((a, p) => a + p.amount, 0))} trendLabel={`${todayPays.length} payments`} data={[3, 5, 4, 6, 5, 8, 7]} />
        <KpiCard tint="lavender" icon={Receipt} label="Billed (all time)" value={money0(all.reduce((a, x) => a + x.grand, 0))} data={[2, 3, 5, 4, 6, 7, 8]} delay={40} />
        <KpiCard tint="rose" icon={IndianRupee} label="Collected (all time)" value={money0(all.reduce((a, x) => a + x.paid, 0))} data={[1, 3, 4, 5, 5, 7, 8]} delay={80} />
        <KpiCard tint="butter" icon={IndianRupee} label="Pending Dues (₹)" value={money0(all.reduce((a, x) => a + x.balance, 0))} trendLabel={`${all.filter((x) => x.balance > 0).length} bills`} data={[6, 5, 6, 4, 5, 4, 4]} delay={120} />
      </div>
      <Card>
        <CardHeader
          icon={Receipt}
          title="Bills"
          action={
            <div className="flex flex-wrap gap-2">
              <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><Input className="h-9 w-[220px] pl-9" placeholder="Search bill, patient, OP" aria-label="Search bills" value={q} onChange={(e) => setQ(e.target.value)} /></div>
              <Segmented size="sm" label="Status" value={f} onChange={setF} options={["All", "Unpaid", "Partially Paid", "Paid", "Cancelled"]} />
              <Button size="sm" variant="secondary" icon={Download} onClick={() => downloadFile(`bills-${t}.csv`, toCSV([["Invoice", "Date", "OP Number", "Patient", "Grand Total", "Paid", "Balance", "Status"], ...rows.map((r) => [r.i.number, fmtDate(r.i.date), r.p.opNumber, r.p.name, r.t.grand, r.t.paid, r.t.balance, r.t.status])]))}>CSV</Button>
            </div>
          }
        />
        {rows.length ? (
          <Table head={["Invoice", "Date", "Patient", "Grand Total", "Amount Paid", "Balance Due", "Status", ""]}>
            {rows.map(({ i, t: tt, p }) => (
              <tr key={i.id} className="cursor-pointer hover:bg-subtle/60" onClick={() => nav(`/patients/${p.id}?tab=bills`)}>
                <td className="tnum font-semibold">{i.number}</td>
                <td className="tnum">{fmtDate(i.date)}</td>
                <td><PatientLine name={p.name} op={p.opNumber} /></td>
                <td className="tnum font-semibold">{money(tt.grand)}</td>
                <td className="tnum text-up">{money(tt.paid)}</td>
                <td className={cn("tnum font-semibold", tt.balance > 0 && "text-down")}>{money(tt.balance)}</td>
                <td><InvoiceStatusChip s={tt.status} /></td>
                <td onClick={(e) => e.stopPropagation()}>{tt.balance > 0 && <Button size="sm" variant="soft" icon={IndianRupee} onClick={() => setPay(i.id)}>Pay</Button>}</td>
              </tr>
            ))}
          </Table>
        ) : <EmptyState icon={Receipt} title="No bills" action={<Button size="sm" onClick={() => setEditor(true)}>Generate a bill</Button>} />}
      </Card>
      <InvoiceEditor open={editor} onClose={() => setEditor(false)} />
      <PaymentModal invoiceId={pay} onClose={() => setPay(null)} />
    </div>
  );
}
