import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Calculator, CheckCircle2, MessageCircle, Plus, Printer, Receipt, Send, Trash2, XCircle } from "lucide-react";
import { getDb, mutate, nextNumber, toast, useDb, useSession } from "@/lib/store";
import { activePlan, estimateTotals } from "@/lib/clinic";
import type { DiscountType, Estimate, EstimateStatus } from "@/lib/types";
import { Button, Chip, EmptyState, Field, Input, Segmented, Select, Table } from "@/components/ui";
import { EstimateStatusChip } from "@/components/signature";
import { addDays, cn, fmtDate, money, todayISO, uid, waLink } from "@/lib/utils";

export function createEstimateFromPlan(patientId: string, planId: string): string {
  let id = "";
  mutate((d) => {
    const plan = d.plans.find((p) => p.id === planId)!;
    const now = new Date().toISOString();
    id = uid();
    const items = plan.items.map((it) => {
      const pr = d.procedures.find((p) => p.id === it.procedureId)!;
      return { id: uid(), procedure: pr.name, tooth: it.tooth, qty: 1, unitPrice: pr.price, discType: "amount" as DiscountType, discValue: 0 };
    });
    const e: Estimate = { id, createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, number: nextNumber(d, "est"), patientId, planId, date: todayISO(), validUntil: addDays(todayISO(), 30), status: "Draft", items, overallDiscType: "percent", overallDiscValue: 0, taxPct: d.settings.taxPct, instalments: [], invoiceId: null };
    d.estimates.push(e);
  }, { action: "create", entity: "Cost Estimation", detail: "Generated from Treatment Plan", patientId });
  return id;
}

/** One click: accepted estimate → Bill (no re-typing). */
export function convertEstimateToBill(estimateId: string): string | null {
  const db = getDb();
  const e = db.estimates.find((x) => x.id === estimateId);
  if (!e || e.status !== "Accepted") return null;
  if (e.invoiceId) return e.invoiceId;
  let invId = "";
  const t = estimateTotals(e);
  mutate((d) => {
    const est = d.estimates.find((x) => x.id === estimateId)!;
    const now = new Date().toISOString();
    invId = uid();
    d.invoices.push({
      id: invId, createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, number: nextNumber(d, "inv"), patientId: est.patientId, date: todayISO(),
      items: est.items.map((l, i) => ({ id: uid(), description: l.procedure, tooth: l.tooth, qty: l.qty, unitPrice: l.unitPrice, discount: Math.round((l.qty * l.unitPrice - t.lines[i]) * 100) / 100, treatmentItemId: null })),
      discount: Math.round(t.overall * 100) / 100, taxPct: est.taxPct, payments: [], cancelled: false, estimateId: est.id, notes: `From estimate ${est.number}`,
    });
    est.invoiceId = invId;
  }, { action: "create", entity: "Bill", detail: `Converted estimate ${e.number} to bill`, patientId: e.patientId });
  return invId;
}

export function EstimatePanel({ patientId }: { patientId: string }) {
  const { role } = useSession();
  const ro = role !== "doctor";
  const nav = useNavigate();
  const db = useDb((d) => d);
  const patient = db.patients.find((p) => p.id === patientId)!;
  const ests = db.estimates.filter((e) => e.patientId === patientId && !e.deletedAt).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const [selId, setSelId] = useState<string | null>(null);
  const est = ests.find((e) => e.id === selId) || ests[0];
  const plans = db.plans.filter((p) => p.patientId === patientId && !p.deletedAt);
  const plan = activePlan(db, patientId);

  const upd = (fn: (e: Estimate) => void, detail?: string) =>
    mutate((d) => {
      const e = d.estimates.find((x) => x.id === est!.id)!;
      fn(e);
      e.updatedAt = new Date().toISOString();
    }, detail ? { action: "update", entity: "Cost Estimation", detail: `${est!.number}: ${detail}`, patientId } : undefined);

  if (!ests.length)
    return (
      <EmptyState
        icon={Calculator}
        title="No Cost Estimation yet"
        text={plan ? "Generate it automatically from the Treatment Plan using Procedure Master prices." : "Create a Treatment Plan first."}
        action={!ro && plan ? <Button icon={Calculator} onClick={() => { const id = createEstimateFromPlan(patientId, plan.id); setSelId(id); toast("Cost Estimation generated"); }}>Generate from Treatment Plan</Button> : undefined}
      />
    );

  const t = est ? estimateTotals(est) : null;
  const editable = !ro && est?.status === "Draft";
  const planTotals = plans.map((p) => {
    const items = p.items.map((it) => ({ id: it.id, procedure: "", tooth: null, qty: 1, unitPrice: db.procedures.find((x) => x.id === it.procedureId)?.price ?? 0, discType: "amount" as DiscountType, discValue: 0 }));
    return { label: p.label, total: estimateTotals({ items, overallDiscType: est!.overallDiscType, overallDiscValue: est!.overallDiscValue, taxPct: est!.taxPct }).grand, selected: p.selected };
  });
  const status = (s: EstimateStatus) => upd((e) => (e.status = s), `Status → ${s}`);
  const shareText = est && t ? `Dear ${patient.name}, your treatment estimate ${est.number} from Gowsalya Dental Care (OP ${patient.opNumber}) is ${money(t.grand)}, valid until ${fmtDate(est.validUntil)}. View/print: ${location.origin}${location.pathname}#/print/estimate/${est.id}` : "";

  return (
    <div className="space-y-4">
      {ests.length > 1 && (
        <div className="flex flex-wrap gap-2">
          {ests.map((e) => (
            <button key={e.id} onClick={() => setSelId(e.id)} className={cn("flex items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] font-semibold", est?.id === e.id ? "border-primary bg-primary-soft text-primary" : "border-line")}>
              <span className="tnum">{e.number}</span><EstimateStatusChip s={e.status} />
            </button>
          ))}
        </div>
      )}
      {est && t && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div>
              <p className="tnum text-[16px] font-semibold">{est.number}</p>
              <p className="text-[12.5px] text-muted">Dated {fmtDate(est.date)} · Valid until {fmtDate(est.validUntil)}</p>
            </div>
            <EstimateStatusChip s={est.status} />
            <div className="ml-auto flex flex-wrap gap-2">
              <Link to={`/print/estimate/${est.id}`} target="_blank"><Button variant="secondary" size="sm" icon={Printer}>Print</Button></Link>
              <a href={waLink(patient.phone, shareText)} target="_blank" rel="noreferrer" onClick={() => !ro && est.status === "Draft" && status("Shared")}><Button variant="secondary" size="sm" icon={MessageCircle}>WhatsApp</Button></a>
              {!ro && est.status === "Draft" && <Button variant="secondary" size="sm" icon={Send} onClick={() => status("Shared")}>Mark shared</Button>}
              {!ro && (est.status === "Shared" || est.status === "Draft") && (
                <>
                  <Button variant="secondary" size="sm" icon={XCircle} onClick={() => status("Declined")}>Declined</Button>
                  <Button size="sm" icon={CheckCircle2} onClick={() => status("Accepted")}>Accepted</Button>
                </>
              )}
              {est.status === "Accepted" && (
                est.invoiceId ? (
                  <Button size="sm" variant="soft" icon={Receipt} onClick={() => nav(`/patients/${patientId}?tab=bills`)}>View bill</Button>
                ) : (
                  <Button size="sm" icon={Receipt} onClick={() => { convertEstimateToBill(est.id); toast("Bill created from the accepted estimate"); nav(`/patients/${patientId}?tab=bills`); }}>Convert accepted estimate to Bill</Button>
                )
              )}
            </div>
          </div>

          <Table head={["Procedure", "Tooth", "Qty", "Unit Price", "Discount", "Line Total", ""]}>
            {est.items.map((l, i) => (
              <tr key={l.id}>
                <td className="font-semibold">{editable ? <Input className="h-9" value={l.procedure} aria-label="Procedure" onChange={(e) => upd((x) => (x.items[i].procedure = e.target.value))} /> : l.procedure}</td>
                <td className="tnum">{l.tooth ?? "—"}</td>
                <td className="w-[80px]">{editable ? <Input className="h-9 w-16 tnum" type="number" min={1} aria-label="Quantity" value={l.qty} onChange={(e) => upd((x) => (x.items[i].qty = Math.max(1, Number(e.target.value))))} /> : <span className="tnum">{l.qty}</span>}</td>
                <td className="w-[130px]">{editable ? <Input className="h-9 w-28 tnum" type="number" aria-label="Unit price" value={l.unitPrice} onChange={(e) => upd((x) => (x.items[i].unitPrice = Number(e.target.value)))} /> : <span className="tnum">{money(l.unitPrice)}</span>}</td>
                <td className="w-[190px]">
                  {editable ? (
                    <div className="flex gap-1">
                      <Input className="h-9 w-20 tnum" type="number" min={0} aria-label="Discount" value={l.discValue} onChange={(e) => upd((x) => (x.items[i].discValue = Number(e.target.value)))} />
                      <Select className="h-9 w-[76px]" aria-label="Discount type" value={l.discType} onChange={(e) => upd((x) => (x.items[i].discType = e.target.value as DiscountType))} options={[{ value: "amount", label: "₹" }, { value: "percent", label: "%" }]} />
                    </div>
                  ) : (
                    <span className="tnum">{l.discValue ? (l.discType === "percent" ? `${l.discValue}%` : money(l.discValue)) : "—"}</span>
                  )}
                </td>
                <td className="tnum font-semibold">{money(t.lines[i])}</td>
                <td>{editable && <Button size="sm" variant="ghost" icon={Trash2} aria-label="Remove line" onClick={() => upd((x) => x.items.splice(i, 1), `Removed ${l.procedure}`)} />}</td>
              </tr>
            ))}
          </Table>
          {editable && <Button variant="ghost" size="sm" icon={Plus} onClick={() => upd((x) => x.items.push({ id: uid(), procedure: "Consultation", tooth: null, qty: 1, unitPrice: 300, discType: "amount", discValue: 0 }))}>Add line</Button>}

          <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
            <div className="space-y-4">
              {planTotals.length > 1 && (
                <div className="rounded-[16px] border border-line p-4">
                  <p className="text-[13px] font-semibold">Plan A vs Plan B totals</p>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    {planTotals.map((p) => (
                      <div key={p.label} className={cn("rounded-[12px] px-4 py-3", p.selected ? "bg-primary-soft" : "bg-subtle")}>
                        <p className="text-[12.5px] font-semibold text-muted">{p.label}{p.selected ? " · selected" : ""}</p>
                        <p className="tnum text-[20px] font-semibold">{money(p.total)}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div className="rounded-[16px] border border-line p-4">
                <div className="flex items-center justify-between">
                  <p className="text-[13px] font-semibold">Instalment schedule <span className="font-normal text-muted">(optional — ortho, implants)</span></p>
                  {!ro && <Button size="sm" variant="ghost" icon={Plus} onClick={() => upd((x) => { const n = x.instalments.length; x.instalments.push({ id: uid(), date: addDays(x.date, n * 30), amount: 0, note: n === 0 ? "On starting treatment" : `Month ${n}` }); const per = Math.round(t.grand / x.instalments.length); x.instalments.forEach((ins) => (ins.amount = per)); }, "Instalment added")}>Add</Button>}
                </div>
                {est.instalments.length ? (
                  <ul className="mt-2 divide-y divide-line text-[13.5px]">
                    {est.instalments.map((ins, i) => (
                      <li key={ins.id} className="flex items-center gap-3 py-2">
                        <span className="tnum w-24 text-muted">{fmtDate(ins.date)}</span>
                        <span className="flex-1">{ins.note}</span>
                        {!ro ? <Input className="h-9 w-28 tnum" type="number" aria-label="Instalment amount" value={ins.amount} onChange={(e) => upd((x) => (x.instalments[i].amount = Number(e.target.value)))} /> : <span className="tnum font-semibold">{money(ins.amount)}</span>}
                        {!ro && <Button size="sm" variant="ghost" icon={Trash2} aria-label="Remove instalment" onClick={() => upd((x) => x.instalments.splice(i, 1))} />}
                      </li>
                    ))}
                    <li className={cn("flex justify-between pt-2 text-[12.5px] font-semibold", Math.abs(est.instalments.reduce((a, b) => a + b.amount, 0) - t.grand) > 1 ? "text-warn" : "text-up")}>
                      <span>Instalments total</span><span className="tnum">{money(est.instalments.reduce((a, b) => a + b.amount, 0))}</span>
                    </li>
                  </ul>
                ) : <p className="mt-2 text-[13px] text-muted">No instalments.</p>}
              </div>
              {!ro && <Field label="Valid until" className="max-w-[220px]"><Input type="date" value={est.validUntil} onChange={(e) => upd((x) => (x.validUntil = e.target.value))} /></Field>}
            </div>
            <div className="rounded-[16px] bg-subtle p-4 text-[14px]">
              <div className="flex justify-between py-1"><span className="text-muted">Subtotal</span><span className="tnum font-semibold">{money(t.subtotal)}</span></div>
              <div className="flex items-center justify-between gap-2 py-1">
                <span className="text-muted">Overall discount</span>
                {editable ? (
                  <span className="flex gap-1">
                    <Input className="h-9 w-20 tnum" type="number" min={0} aria-label="Overall discount" value={est.overallDiscValue} onChange={(e) => upd((x) => (x.overallDiscValue = Number(e.target.value)))} />
                    <Segmented size="sm" label="Discount type" value={est.overallDiscType} onChange={(v) => upd((x) => (x.overallDiscType = v))} options={[{ value: "amount", label: "₹" }, { value: "percent", label: "%" }]} />
                  </span>
                ) : <span className="tnum font-semibold">− {money(t.overall)}</span>}
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="text-muted">Tax (%)</span>
                {editable ? <Input className="h-9 w-20 tnum" type="number" min={0} aria-label="Tax percent" value={est.taxPct} onChange={(e) => upd((x) => (x.taxPct = Number(e.target.value)))} /> : <span className="tnum font-semibold">{est.taxPct}% · {money(t.tax)}</span>}
              </div>
              <div className="mt-2 flex items-end justify-between border-t border-line pt-3">
                <span className="font-semibold">Grand Total</span>
                <span className="tnum text-[24px] font-semibold text-primary">{money(t.grand)}</span>
              </div>
              {!editable && !ro && est.status !== "Accepted" && <Button variant="ghost" size="sm" className="mt-2" onClick={() => upd((x) => (x.status = "Draft"), "Re-opened for editing")}>Re-open to edit</Button>}
              {ro && <Chip className="mt-3" tone="neutral">Read-only for reception</Chip>}
            </div>
          </div>
        </>
      )}
      {!ro && plan && <Button variant="ghost" size="sm" icon={Calculator} onClick={() => { const id = createEstimateFromPlan(patientId, plan.id); setSelId(id); toast("New estimate generated from the selected plan"); }}>New estimate from {plan.label}</Button>}
    </div>
  );
}
