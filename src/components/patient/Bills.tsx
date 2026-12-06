import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Ban, IndianRupee, MessageCircle, Plus, Printer, Receipt, Trash2, Wallet } from "lucide-react";
import { getDb, mutate, nextNumber, toast, useDb } from "@/lib/store";
import { activePlan, invoiceTotals } from "@/lib/clinic";
import type { Invoice, InvoiceItem, PayMode } from "@/lib/types";
import { Button, Chip, EmptyState, Field, Input, Modal, Segmented, Select, Table, Textarea } from "@/components/ui";
import { InvoiceStatusChip } from "@/components/signature";
import { cn, fmtDate, money, todayISO, uid, waLink } from "@/lib/utils";
import { PatientPicker } from "./Booking";

/** New / edit bill. Lines can come from completed treatment items, an accepted estimate, or manual entry. */
export function InvoiceEditor({ open, onClose, patientId: pid, invoiceId, onSaved }: { open: boolean; onClose: () => void; patientId?: string | null; invoiceId?: string | null; onSaved?: (id: string) => void }) {
  const db = useDb((d) => d);
  const existing = invoiceId ? db.invoices.find((i) => i.id === invoiceId) : undefined;
  const [patientId, setPatientId] = useState<string | null>(pid ?? null);
  const [items, setItems] = useState<InvoiceItem[]>([]);
  const [discount, setDiscount] = useState(0);
  const [taxPct, setTaxPct] = useState(0);
  const [notes, setNotes] = useState("");
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    if (!open) return;
    setPatientId(existing?.patientId ?? pid ?? null);
    setItems(existing ? structuredClone(existing.items) : []);
    setDiscount(existing?.discount ?? 0);
    setTaxPct(existing?.taxPct ?? getDb().settings.taxPct);
    setNotes(existing?.notes ?? "");
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const plan = patientId ? activePlan(db, patientId) : undefined;
  const billedIds = new Set(db.invoices.filter((i) => i.patientId === patientId && !i.cancelled && i.id !== invoiceId).flatMap((i) => i.items.map((l) => l.treatmentItemId)).filter(Boolean));
  const completed = plan?.items.filter((i) => i.status === "Completed" && !billedIds.has(i.id) && !items.some((l) => l.treatmentItemId === i.id)) ?? [];
  const accepted = patientId ? db.estimates.filter((e) => e.patientId === patientId && e.status === "Accepted" && !e.invoiceId) : [];
  const recentRx = patientId ? db.prescriptions.filter((r) => r.patientId === patientId).sort((a, b) => b.date.localeCompare(a.date))[0] : undefined;

  const set = (fn: (x: InvoiceItem[]) => void) => {
    setItems((cur) => {
      const n = structuredClone(cur);
      fn(n);
      return n;
    });
    setDirty(true);
  };
  const temp: Invoice = { id: "", createdAt: "", updatedAt: "", createdBy: "", number: "", patientId: patientId ?? "", date: todayISO(), items, discount, taxPct, payments: existing?.payments ?? [], cancelled: false, notes };
  const t = invoiceTotals(temp);

  const save = () => {
    if (!patientId || !items.length) return;
    let id = existing?.id ?? "";
    mutate((d) => {
      const now = new Date().toISOString();
      if (existing) {
        const inv = d.invoices.find((i) => i.id === existing.id)!;
        Object.assign(inv, { items, discount, taxPct, notes, updatedAt: now });
      } else {
        id = uid();
        d.invoices.push({ id, createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, number: nextNumber(d, "inv"), patientId, date: todayISO(), items, discount, taxPct, payments: [], cancelled: false, notes, estimateId: null });
      }
    }, { action: existing ? "update" : "create", entity: "Bill", detail: `${existing ? "Edited" : "Generated"} bill for ${money(t.grand)}`, patientId });
    toast(existing ? "Bill updated" : "Bill generated");
    setDirty(false);
    onSaved?.(id);
    onClose();
  };
  const close = () => {
    if (dirty && !confirm("Discard unsaved changes to this bill?")) return;
    onClose();
  };

  return (
    <Modal open={open} onClose={close} title={existing ? `Edit ${existing.number}` : "Bill Generation"} subtitle="Invoice number is generated automatically and linked to the OP Number" width={900} footer={<><Button variant="secondary" onClick={close}>Cancel</Button><Button icon={Receipt} disabled={!patientId || !items.length} onClick={save}>{existing ? "Save bill" : "Generate bill"}</Button></>}>
      <div className="space-y-4">
        <Field label="Patient" required>{existing ? <PatientPicker value={patientId} onChange={() => {}} allowQuickAdd={false} /> : <PatientPicker value={patientId} onChange={setPatientId} />}</Field>
        {patientId && (
          <div className="flex flex-wrap gap-2">
            {completed.length > 0 && (
              <Button variant="soft" size="sm" icon={Plus} onClick={() => set((x) => completed.forEach((it) => { const pr = db.procedures.find((p) => p.id === it.procedureId)!; x.push({ id: uid(), description: pr.name, tooth: it.tooth, qty: 1, unitPrice: pr.price, discount: 0, treatmentItemId: it.id }); }))}>
                Add {completed.length} completed treatment item{completed.length > 1 ? "s" : ""}
              </Button>
            )}
            {accepted.map((e) => (
              <Button key={e.id} variant="soft" size="sm" icon={Plus} onClick={() => set((x) => e.items.forEach((l) => x.push({ id: uid(), description: l.procedure, tooth: l.tooth, qty: l.qty, unitPrice: l.unitPrice, discount: l.discType === "percent" ? (l.qty * l.unitPrice * l.discValue) / 100 : l.discValue, treatmentItemId: null })))}>
                Lines from accepted estimate {e.number}
              </Button>
            ))}
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => set((x) => x.push({ id: uid(), description: "Consultation", tooth: null, qty: 1, unitPrice: 300, discount: 0 }))}>Consultation</Button>
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => set((x) => x.push({ id: uid(), description: "IOPA X-ray", tooth: null, qty: 1, unitPrice: 250, discount: 0 }))}>X-ray</Button>
            {recentRx && (
              <Button variant="secondary" size="sm" icon={Plus} onClick={() => set((x) => recentRx.items.forEach((r) => { const m = db.medicines.find((mm) => mm.id === r.medicineId); x.push({ id: uid(), description: `${r.name} ${r.strength}`, tooth: null, qty: r.qty, unitPrice: m ? Math.round((m.price / (m.form === "Tablet" || m.form === "Capsule" ? 10 : 1)) * 100) / 100 : 0, discount: 0 }); }))}>
                Medicines from last Rx
              </Button>
            )}
            <Button variant="secondary" size="sm" icon={Plus} onClick={() => set((x) => x.push({ id: uid(), description: "", tooth: null, qty: 1, unitPrice: 0, discount: 0 }))}>Manual line</Button>
          </div>
        )}
        <Table head={["Description", "Tooth", "Qty", "Unit price", "Discount ₹", "Amount", ""]}>
          {items.map((l, i) => (
            <tr key={l.id}>
              <td><Input className="h-9 min-w-[180px]" aria-label="Description" value={l.description} onChange={(e) => set((x) => (x[i].description = e.target.value))} /></td>
              <td><Input className="h-9 w-16 tnum" aria-label="Tooth" value={l.tooth ?? ""} onChange={(e) => set((x) => (x[i].tooth = e.target.value ? Number(e.target.value.replace(/\D/g, "")) : null))} /></td>
              <td><Input className="h-9 w-16 tnum" type="number" min={1} aria-label="Qty" value={l.qty} onChange={(e) => set((x) => (x[i].qty = Math.max(1, Number(e.target.value))))} /></td>
              <td><Input className="h-9 w-28 tnum" type="number" min={0} aria-label="Unit price" value={l.unitPrice} onChange={(e) => set((x) => (x[i].unitPrice = Number(e.target.value)))} /></td>
              <td><Input className="h-9 w-24 tnum" type="number" min={0} aria-label="Line discount" value={l.discount} onChange={(e) => set((x) => (x[i].discount = Number(e.target.value)))} /></td>
              <td className="tnum font-semibold">{money(l.qty * l.unitPrice - l.discount)}</td>
              <td><Button size="sm" variant="ghost" icon={Trash2} aria-label="Remove line" onClick={() => set((x) => x.splice(i, 1))} /></td>
            </tr>
          ))}
          {!items.length && <tr><td colSpan={7} className="py-6 text-center text-muted">Add lines from treatment, an accepted estimate, or manually.</td></tr>}
        </Table>
        <div className="grid gap-4 md:grid-cols-[1fr_320px]">
          <Field label="Notes"><Textarea className="min-h-[72px]" value={notes} onChange={(e) => { setNotes(e.target.value); setDirty(true); }} /></Field>
          <div className="rounded-[16px] bg-subtle p-4 text-[14px]">
            <div className="flex justify-between py-1"><span className="text-muted">Subtotal</span><span className="tnum font-semibold">{money(t.subtotal)}</span></div>
            <div className="flex items-center justify-between py-1"><span className="text-muted">Discount ₹</span><Input className="h-9 w-24 tnum" type="number" min={0} aria-label="Bill discount" value={discount} onChange={(e) => { setDiscount(Number(e.target.value)); setDirty(true); }} /></div>
            <div className="flex items-center justify-between py-1"><span className="text-muted">Tax %</span><Input className="h-9 w-24 tnum" type="number" min={0} aria-label="Tax percent" value={taxPct} onChange={(e) => { setTaxPct(Number(e.target.value)); setDirty(true); }} /></div>
            <div className="mt-2 flex items-end justify-between border-t border-line pt-3"><span className="font-semibold">Grand Total</span><span className="tnum text-[22px] font-semibold text-primary">{money(t.grand)}</span></div>
          </div>
        </div>
      </div>
    </Modal>
  );
}

export function PaymentModal({ invoiceId, onClose }: { invoiceId: string | null; onClose: () => void }) {
  const inv = useDb((d) => d.invoices.find((i) => i.id === invoiceId));
  const [amount, setAmount] = useState("");
  const [mode, setMode] = useState<PayMode>("UPI");
  const [ref, setRef] = useState("");
  const [date, setDate] = useState(todayISO());
  useEffect(() => {
    if (inv) {
      setAmount(String(invoiceTotals(inv).balance));
      setMode("UPI");
      setRef("");
      setDate(todayISO());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceId]);
  if (!inv) return null;
  const t = invoiceTotals(inv);
  const amt = Number(amount);
  const over = amt > t.balance + 0.001;
  const save = () => {
    if (!amt || amt <= 0 || over) return;
    let rc = "";
    mutate((d) => {
      const x = d.invoices.find((i) => i.id === inv.id)!;
      rc = nextNumber(d, "rcpt");
      x.payments.push({ id: uid(), date, amount: amt, mode, ref, receiptNo: rc });
      x.updatedAt = new Date().toISOString();
    }, { action: "create", entity: "Payment", detail: `${money(amt)} by ${mode} on ${inv.number}`, patientId: inv.patientId });
    toast(`Payment recorded · Receipt ${rc}`);
    onClose();
  };
  return (
    <Modal open onClose={onClose} title="Record payment" subtitle={`${inv.number} · Balance due ${money(t.balance)}`} width={520} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={IndianRupee} disabled={!amt || amt <= 0 || over} onClick={save}>Save payment</Button></>}>
      <div className="space-y-4">
        <Field label="Amount (₹)" required error={over ? `Cannot exceed the balance of ${money(t.balance)}` : undefined}>
          <Input autoFocus type="number" min={0} step="0.01" className="tnum text-[18px] font-semibold" value={amount} onChange={(e) => setAmount(e.target.value)} />
          <div className="mt-1 flex gap-2">
            {[0.25, 0.5, 1].map((f) => <button key={f} type="button" className="rounded-full border border-line px-2.5 py-1 text-[12px] font-semibold hover:border-primary" onClick={() => setAmount(String(Math.round(t.balance * f)))}>{f === 1 ? "Full balance" : `${f * 100}%`}</button>)}
          </div>
        </Field>
        <Field label="Mode"><Segmented label="Payment mode" value={mode} onChange={setMode} options={["Cash", "UPI", "Card", "Bank Transfer"]} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></Field>
          <Field label="Reference no."><Input value={ref} onChange={(e) => setRef(e.target.value)} placeholder={mode === "Cash" ? "—" : "UTR / txn id"} /></Field>
        </div>
      </div>
    </Modal>
  );
}

export function CancelBillModal({ invoiceId, onClose }: { invoiceId: string | null; onClose: () => void }) {
  const inv = useDb((d) => d.invoices.find((i) => i.id === invoiceId));
  const [reason, setReason] = useState("");
  if (!inv) return null;
  return (
    <Modal open onClose={onClose} title={`Cancel ${inv.number}?`} subtitle="Bills are never deleted. A cancelled bill stays in the records with its reason." width={520} footer={<><Button variant="secondary" onClick={onClose}>Keep bill</Button><Button variant="danger" icon={Ban} disabled={reason.trim().length < 4} onClick={() => { mutate((d) => { const x = d.invoices.find((i) => i.id === inv.id)!; x.cancelled = true; x.cancelReason = reason.trim(); }, { action: "cancel", entity: "Bill", detail: `${inv.number} cancelled: ${reason.trim()}`, patientId: inv.patientId }); toast("Bill cancelled"); onClose(); }}>Cancel bill</Button></>}>
      <Field label="Reason" required hint="At least 4 characters"><Textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Duplicate bill, wrong patient" /></Field>
    </Modal>
  );
}

export function BillsPanel({ patientId }: { patientId: string }) {
  const db = useDb((d) => d);
  const patient = db.patients.find((p) => p.id === patientId)!;
  const invs = db.invoices.filter((i) => i.patientId === patientId && !i.deletedAt).sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
  const [editor, setEditor] = useState<{ id?: string } | null>(null);
  const [pay, setPay] = useState<string | null>(null);
  const [cancel, setCancel] = useState<string | null>(null);

  // Patient ledger with running balance
  type Row = { date: string; text: string; debit: number; credit: number; key: string };
  const rows: Row[] = [];
  for (const i of invs) {
    if (i.cancelled) continue;
    rows.push({ key: i.id, date: i.date, text: `Bill ${i.number}`, debit: invoiceTotals(i).grand, credit: 0 });
    for (const p of i.payments) rows.push({ key: p.id, date: p.date, text: `Payment ${p.receiptNo} (${p.mode})`, debit: 0, credit: p.amount });
  }
  rows.sort((a, b) => a.date.localeCompare(b.date));
  let run = 0;

  return (
    <div className="space-y-5">
      <div className="flex justify-end"><Button icon={Receipt} onClick={() => setEditor({})}>New bill</Button></div>
      {!invs.length ? (
        <EmptyState icon={Receipt} title="No bills yet" text="Create a bill from completed treatment, an accepted estimate, or manual lines." action={<Button size="sm" onClick={() => setEditor({})}>Generate bill</Button>} />
      ) : (
        <div className="space-y-3">
          {[...invs].reverse().map((i) => {
            const t = invoiceTotals(i);
            return (
              <div key={i.id} className={cn("rounded-[16px] border border-line p-4", i.cancelled && "opacity-70")}>
                <div className="flex flex-wrap items-center gap-3">
                  <div>
                    <p className="tnum text-[15px] font-semibold">{i.number}</p>
                    <p className="text-[12.5px] text-muted">{fmtDate(i.date)} · {i.items.length} lines{i.estimateId ? " · from estimate" : ""}</p>
                  </div>
                  <InvoiceStatusChip s={t.status} />
                  <div className="ml-auto grid grid-cols-3 gap-4 text-right">
                    <div><p className="text-[11.5px] text-muted">Grand Total</p><p className="tnum font-semibold">{money(t.grand)}</p></div>
                    <div><p className="text-[11.5px] text-muted">Amount Paid</p><p className="tnum font-semibold text-up">{money(t.paid)}</p></div>
                    <div><p className="text-[11.5px] text-muted">Balance Due</p><p className={cn("tnum font-semibold", t.balance > 0 ? "text-down" : "")}>{money(t.balance)}</p></div>
                  </div>
                </div>
                {i.cancelled && <p className="mt-2 text-[12.5px] font-semibold text-down">Cancelled — {i.cancelReason}</p>}
                {i.payments.length > 0 && (
                  <ul className="mt-3 flex flex-wrap gap-2 text-[12px]">
                    {i.payments.map((p) => (
                      <li key={p.id} className="flex items-center gap-1.5 rounded-full bg-subtle px-2.5 py-1">
                        <Wallet className="h-3.5 w-3.5 text-muted" /><span className="tnum font-semibold">{money(p.amount)}</span> · {p.mode} · {fmtDate(p.date)}
                        <Link to={`/print/receipt/${p.id}`} target="_blank" className="ml-1 font-semibold text-primary underline">Receipt</Link>
                      </li>
                    ))}
                  </ul>
                )}
                {!i.cancelled && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {t.balance > 0 && <Button size="sm" icon={IndianRupee} onClick={() => setPay(i.id)}>Record payment</Button>}
                    <Link to={`/print/invoice/${i.id}`} target="_blank"><Button size="sm" variant="secondary" icon={Printer}>Invoice</Button></Link>
                    <a href={waLink(patient.phone, `Dear ${patient.name}, your bill ${i.number} from Gowsalya Dental Care: Total ${money(t.grand)}, Paid ${money(t.paid)}, Balance ${money(t.balance)}. ${location.origin}${location.pathname}#/print/invoice/${i.id}`)} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary" icon={MessageCircle}>WhatsApp</Button></a>
                    {!i.payments.length && <Button size="sm" variant="ghost" onClick={() => setEditor({ id: i.id })}>Edit</Button>}
                    <Button size="sm" variant="ghost" icon={Ban} onClick={() => setCancel(i.id)}>Cancel</Button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {rows.length > 0 && (
        <div>
          <h4 className="mb-2 text-[14px] font-semibold">Patient ledger</h4>
          <Table head={["Date", "Entry", "Debit", "Credit", "Running balance"]}>
            {rows.map((r) => {
              run += r.debit - r.credit;
              return (
                <tr key={r.key}>
                  <td className="tnum">{fmtDate(r.date)}</td>
                  <td>{r.text}</td>
                  <td className="tnum">{r.debit ? money(r.debit) : "—"}</td>
                  <td className="tnum text-up">{r.credit ? money(r.credit) : "—"}</td>
                  <td className={cn("tnum font-semibold", run > 0 && "text-down")}>{money(run)}</td>
                </tr>
              );
            })}
          </Table>
        </div>
      )}
      <InvoiceEditor open={!!editor} onClose={() => setEditor(null)} patientId={patientId} invoiceId={editor?.id} />
      <PaymentModal invoiceId={pay} onClose={() => setPay(null)} />
      <CancelBillModal invoiceId={cancel} onClose={() => setCancel(null)} />
      {invs.some((i) => i.cancelled) && <Chip tone="neutral">Cancelled bills are kept for audit</Chip>}
    </div>
  );
}
