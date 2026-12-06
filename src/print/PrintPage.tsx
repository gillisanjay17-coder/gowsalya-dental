import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router-dom";
import QRCode from "qrcode";
import { ArrowLeft, MessageCircle, Printer } from "lucide-react";
import { useDb, useSession, mutate } from "@/lib/store";
import { estimateTotals, invoiceTotals, latestCaseSheet, patientAlerts } from "@/lib/clinic";
import { examSummary, intraOralSummary, orthoSummary, dmft, teethPresent } from "@/lib/dental";
import { CONDITIONS, type Patient } from "@/lib/types";
import { fmtDate, fmtDateTime, money, todayISO, waLink } from "@/lib/utils";
import { ToothChart } from "@/components/dental/ToothChart";
import { TAMIL } from "@/components/patient/Rx";

function Letterhead({ title, number }: { title: string; number?: string }) {
  const s = useDb((d) => d.settings);
  return (
    <header className="flex items-start justify-between gap-6 border-b-2 pb-4" style={{ borderColor: "#07767B" }}>
      <div className="flex items-start gap-3">
        <span className="grid h-14 w-14 place-items-center rounded-[14px]" style={{ background: "#07767B" }}>
          <svg viewBox="0 0 24 24" className="h-9 w-9" aria-hidden><path d="M8 3.5c-2.3 0-3.6 1.8-3.6 4.1 0 2.1.9 3.2 1.4 5 .6 1.9.7 5.4 2.4 5.4 1.4 0 1.5-3 2.3-4.5.4-.8 1.3-.8 1.7 0 .8 1.5.9 4.5 2.3 4.5 1.7 0 1.8-3.5 2.4-5.4.5-1.8 1.4-2.9 1.4-5 0-2.3-1.3-4.1-3.6-4.1-1.5 0-2.4.9-3.4.9S9.5 3.5 8 3.5Z" fill="#fff" /></svg>
        </span>
        <div>
          <h1 className="text-[22px] font-bold" style={{ color: "#07767B" }}>{s.clinic.name}</h1>
          <p className="text-[12px] text-[#555]">{s.clinic.tagline}</p>
          <p className="mt-1 max-w-[95mm] text-[11.5px] text-[#555]">{s.clinic.address}</p>
          <p className="text-[11.5px] text-[#555]">{s.clinic.phone} · {s.clinic.email}{s.clinic.gstin ? ` · GSTIN ${s.clinic.gstin}` : ""}</p>
        </div>
      </div>
      <div className="text-right">
        <p className="text-[15px] font-bold">{s.doctor.name}</p>
        <p className="text-[12px]">{s.doctor.qualification}</p>
        <p className="text-[11.5px] text-[#555]">{s.doctor.regNo}</p>
        <p className="mt-3 inline-block rounded-full px-3 py-1 text-[12px] font-bold text-white" style={{ background: "#07767B" }}>{title}</p>
        {number && <p className="mt-1 text-[12px] font-semibold tabular-nums">{number}</p>}
      </div>
    </header>
  );
}

function PatientBlock({ p, date, extra }: { p: Patient; date: string; extra?: ReactNode }) {
  return (
    <section className="mt-4 grid grid-cols-4 gap-x-4 gap-y-1.5 rounded-[10px] border border-[#ddd] p-3 text-[12px]">
      <div><span className="text-[#777]">Patient</span><br /><b>{p.name}</b></div>
      <div><span className="text-[#777]">OP Number</span><br /><b className="tabular-nums">{p.opNumber}</b></div>
      <div><span className="text-[#777]">Age / Gender</span><br /><b>{p.age} y / {p.gender}</b></div>
      <div><span className="text-[#777]">Date</span><br /><b>{fmtDate(date)}</b></div>
      <div className="col-span-2"><span className="text-[#777]">Address</span><br />{[p.address.door, p.address.area, p.address.city, p.address.pin].filter(Boolean).join(", ") || "—"}</div>
      <div><span className="text-[#777]">Phone</span><br />+91 {p.phone}</div>
      <div>{extra}</div>
    </section>
  );
}

function Signature({ label = "Doctor's signature" }: { label?: string }) {
  const s = useDb((d) => d.settings);
  return (
    <div className="mt-10 flex items-end justify-between text-[12px]">
      <p className="text-[#777]">Generated {fmtDateTime(new Date().toISOString())}</p>
      <div className="text-center">
        {s.doctor.signature ? <img src={s.doctor.signature} alt="" className="mx-auto h-12" /> : <div className="h-12" />}
        <div className="w-56 border-t border-[#999] pt-1">{label}<br /><b>{s.doctor.name}</b>, {s.doctor.qualification}</div>
      </div>
    </div>
  );
}

const th = "border-b border-[#ccc] bg-[#F1F7F7] px-2 py-1.5 text-left text-[11.5px] font-bold uppercase tracking-wide text-[#05605F]";
const td = "border-b border-[#eee] px-2 py-1.5 text-[12.5px] align-top";

export function PrintPage() {
  const { kind, id } = useParams();
  const db = useDb((d) => d);
  const { role } = useSession();
  const [qr, setQr] = useState("");

  let content: ReactNode = <p>Document not found.</p>;
  let share: { phone: string; text: string } | null = null;
  let docTitle = "";

  const clinicalOnly = kind === "case-sheet" || kind === "prescription" || kind === "consent";
  const inv = kind === "invoice" ? db.invoices.find((i) => i.id === id) : kind === "receipt" ? db.invoices.find((i) => i.payments.some((p) => p.id === id)) : undefined;
  const upiAmount = inv ? (kind === "invoice" ? invoiceTotals(inv).balance : 0) : 0;
  useEffect(() => {
    if (kind !== "invoice" || !inv || upiAmount <= 0) return;
    const url = `upi://pay?pa=${encodeURIComponent(db.settings.clinic.upiId)}&pn=${encodeURIComponent(db.settings.clinic.name)}&am=${upiAmount.toFixed(2)}&cu=INR&tn=${encodeURIComponent(inv.number)}`;
    QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: "#05605F" } }).then(setQr);
  }, [kind, inv, upiAmount, db.settings.clinic]);

  if (clinicalOnly && role !== "doctor") content = <p className="text-[14px]">This document contains clinical details and can be printed by the doctor only.</p>;
  else if (kind === "case-sheet") {
    const p = db.patients.find((x) => x.id === id);
    const cs = p && latestCaseSheet(db, p.id);
    if (p && cs) {
      const v = db.visits.find((x) => x.id === cs.visitId);
      docTitle = `Case Sheet — ${p.opNumber}`;
      content = (
        <>
          <Letterhead title="CASE SHEET" number={`Visit ${v?.visitNo ?? 1}`} />
          <PatientBlock p={p} date={v?.date ?? todayISO()} extra={<><span className="text-[#777]">Occupation / Marital</span><br />{p.occupation || "—"} / {p.maritalStatus}</>} />
          <h2 className="mt-4 text-[13px] font-bold text-[#05605F]">Past Medical History</h2>
          <table className="mt-1 w-full border-collapse"><tbody>{CONDITIONS.map((c) => <tr key={c.key}><td className={td + " w-[34mm] font-semibold"}>{c.label}</td><td className={td}>{cs.medical.conditions[c.key].yes ? <b style={{ color: "#B91C1C" }}>Yes</b> : "No"}{cs.medical.conditions[c.key].note ? ` — ${cs.medical.conditions[c.key].note}` : ""}</td></tr>)}
            {cs.medical.allergies && <tr><td className={td + " font-semibold"}>Drug allergies</td><td className={td}><b style={{ color: "#B91C1C" }}>{cs.medical.allergies}</b></td></tr>}
            {cs.medical.currentMedications && <tr><td className={td + " font-semibold"}>Current medications</td><td className={td}>{cs.medical.currentMedications}</td></tr>}
          </tbody></table>
          <h2 className="mt-4 text-[13px] font-bold text-[#05605F]">Dental History</h2>
          <p className="text-[12.5px]"><b>Chief Complaint:</b> {cs.dental.chiefComplaint || "—"}</p>
          <p className="text-[12.5px]"><b>History of Present Illness:</b> {[cs.dental.hpi.onset, cs.dental.hpi.duration, cs.dental.hpi.painType.join(", "), cs.dental.hpi.triggers.join(", "), cs.dental.hpi.relieving, cs.dental.hpi.swelling ? "Swelling present" : ""].filter(Boolean).join(" · ") || "—"}</p>
          <p className="text-[12.5px]"><b>Past Dental History:</b> {[cs.dental.past.procedures.join(", "), cs.dental.past.lastVisit, cs.dental.past.habits.join(", "), cs.dental.past.brushing].filter(Boolean).join(" · ") || "—"}</p>
          <h2 className="mt-4 text-[13px] font-bold text-[#05605F]">Clinical Examination</h2>
          <div className="grid grid-cols-[1fr_78mm] gap-4">
            <div className="text-[12.5px]">
              <p><b>Intra Oral Examination:</b> {intraOralSummary(cs.exam)}</p>
              <p className="mt-1"><b>Summary:</b> {examSummary(cs.exam)}</p>
              <p className="mt-1"><b>Number of Teeth:</b> {teethPresent(cs.exam)} · <b>DMFT:</b> {dmft(cs.exam).total}</p>
              <p className="mt-1"><b>Ortho:</b> {orthoSummary(cs.exam)}</p>
              {cs.exam.vitals.bpSys && <p className="mt-1"><b>Vitals:</b> BP {cs.exam.vitals.bpSys}/{cs.exam.vitals.bpDia} mmHg · Pulse {cs.exam.vitals.pulse ?? "—"} · RBS {cs.exam.vitals.rbs ?? "—"} mg/dL{cs.exam.vitals.hba1c ? ` · HbA1c ${cs.exam.vitals.hba1c}%` : ""}</p>}
              {cs.exam.investigations.length > 0 && <p className="mt-1"><b>Investigations advised:</b> {cs.exam.investigations.join(", ")}</p>}
            </div>
            <div className="print-avoid"><ToothChart exam={cs.exam} compact showLegend={false} /></div>
          </div>
          <h2 className="mt-3 text-[13px] font-bold text-[#05605F]">Provisional Diagnosis</h2>
          <ul className="list-disc pl-5 text-[12.5px]">{cs.diagnoses.map((d) => <li key={d.id}>{d.text}{d.teeth.length ? ` — teeth ${d.teeth.join(", ")}` : ""} ({d.kind}, {fmtDate(d.date)})</li>)}{!cs.diagnoses.length && <li>—</li>}</ul>
          <Signature />
        </>
      );
    }
  } else if (kind === "prescription") {
    const rx = db.prescriptions.find((r) => r.id === id);
    const p = rx && db.patients.find((x) => x.id === rx.patientId);
    if (rx && p) {
      docTitle = `Prescription — ${p.opNumber}`;
      const alerts = patientAlerts(db, p.id);
      share = { phone: p.phone, text: `Prescription for ${p.name} (${p.opNumber}) from Gowsalya Dental Care: ${location.href}` };
      content = (
        <>
          <Letterhead title="PRESCRIPTION" />
          <PatientBlock p={p} date={rx.date} extra={alerts.length ? <><span className="text-[#777]">Alerts</span><br /><b style={{ color: "#B91C1C" }}>{alerts.map((a) => a.label).join(", ")}</b></> : undefined} />
          <p className="mt-3 text-[12.5px]"><b>Diagnosis:</b> {rx.diagnosis || "—"}</p>
          <p className="mt-3 text-[28px] font-bold italic" style={{ color: "#07767B" }}>℞</p>
          <table className="w-full border-collapse">
            <thead><tr><th className={th}>#</th><th className={th}>Medicine</th><th className={th}>Dosage{rx.bilingual && <span className="block font-tamil normal-case tracking-normal">{TAMIL.dosage}</span>}</th><th className={th}>Food</th><th className={th}>Days</th><th className={th}>Qty</th></tr></thead>
            <tbody>
              {rx.items.map((it, i) => (
                <tr key={it.id}>
                  <td className={td}>{i + 1}</td>
                  <td className={td}><b>{it.name}</b> {it.strength}<br /><span className="text-[11.5px] text-[#666]">{it.form}{it.instructions ? ` · ${it.instructions}` : ""}</span></td>
                  <td className={td + " tabular-nums font-bold"}>{it.dosage}{rx.bilingual && it.dosage === "SOS" && <span className="block font-tamil text-[11px] font-normal">{TAMIL.SOS}</span>}</td>
                  <td className={td}>{it.timing}{rx.bilingual && it.timing in TAMIL && <span className="block font-tamil text-[11px]">{TAMIL[it.timing as "After Food"]}</span>}</td>
                  <td className={td + " tabular-nums"}>{it.days}{rx.bilingual && <span className="font-tamil text-[11px]"> {TAMIL.days}</span>}</td>
                  <td className={td + " tabular-nums"}>{it.qty}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rx.advice && <><h2 className="mt-4 text-[13px] font-bold text-[#05605F]">Advice</h2><p className="text-[12.5px]">{rx.advice}</p></>}
          <p className="mt-3 text-[12.5px]"><b>Review on:</b> {fmtDate(rx.reviewDate)}</p>
          <Signature />
        </>
      );
    }
  } else if (kind === "estimate") {
    const e = db.estimates.find((x) => x.id === id);
    const p = e && db.patients.find((x) => x.id === e.patientId);
    if (e && p) {
      docTitle = `Estimate ${e.number}`;
      const t = estimateTotals(e);
      share = { phone: p.phone, text: `Treatment estimate ${e.number} for ${p.name} (${p.opNumber}): ${money(t.grand)}. ${location.href}` };
      content = (
        <>
          <Letterhead title="COST ESTIMATE" number={e.number} />
          <PatientBlock p={p} date={e.date} extra={<><span className="text-[#777]">Valid until</span><br /><b>{fmtDate(e.validUntil)}</b></>} />
          <table className="mt-4 w-full border-collapse">
            <thead><tr><th className={th}>Procedure</th><th className={th}>Tooth</th><th className={th}>Qty</th><th className={th + " text-right"}>Unit price</th><th className={th + " text-right"}>Discount</th><th className={th + " text-right"}>Line total</th></tr></thead>
            <tbody>{e.items.map((l, i) => <tr key={l.id}><td className={td}>{l.procedure}</td><td className={td}>{l.tooth ?? "—"}</td><td className={td}>{l.qty}</td><td className={td + " text-right tabular-nums"}>{money(l.unitPrice)}</td><td className={td + " text-right tabular-nums"}>{l.discValue ? (l.discType === "percent" ? `${l.discValue}%` : money(l.discValue)) : "—"}</td><td className={td + " text-right tabular-nums font-semibold"}>{money(t.lines[i])}</td></tr>)}</tbody>
          </table>
          <Totals rows={[["Subtotal", money(t.subtotal)], ["Overall discount", `− ${money(t.overall)}`], [`Tax (${e.taxPct}%)`, money(t.tax)]]} grand={money(t.grand)} />
          {e.instalments.length > 0 && <><h2 className="mt-4 text-[13px] font-bold text-[#05605F]">Instalment schedule</h2><table className="w-full border-collapse"><tbody>{e.instalments.map((x) => <tr key={x.id}><td className={td}>{fmtDate(x.date)}</td><td className={td}>{x.note}</td><td className={td + " text-right tabular-nums"}>{money(x.amount)}</td></tr>)}</tbody></table></>}
          <p className="mt-4 text-[11.5px] text-[#555]">This is an estimate. The final bill may change if the treatment plan changes during treatment. Valid until {fmtDate(e.validUntil)}.</p>
          <div className="mt-10 flex justify-between text-[12px]"><div className="w-56 border-t border-[#999] pt-1 text-center">Patient's signature<br /><b>{p.name}</b></div><Signature label="For Gowsalya Dental Care" /></div>
        </>
      );
    }
  } else if (kind === "invoice" && inv) {
    const p = db.patients.find((x) => x.id === inv.patientId)!;
    const t = invoiceTotals(inv);
    docTitle = `Invoice ${inv.number}`;
    share = { phone: p.phone, text: `Invoice ${inv.number} for ${p.name} (${p.opNumber}): total ${money(t.grand)}, balance ${money(t.balance)}. ${location.href}` };
    content = (
      <>
        <Letterhead title={inv.cancelled ? "INVOICE — CANCELLED" : "INVOICE"} number={inv.number} />
        <PatientBlock p={p} date={inv.date} extra={<><span className="text-[#777]">Status</span><br /><b>{t.status}</b></>} />
        <table className="mt-4 w-full border-collapse">
          <thead><tr><th className={th}>#</th><th className={th}>Description</th><th className={th}>Tooth</th><th className={th}>Qty</th><th className={th + " text-right"}>Rate</th><th className={th + " text-right"}>Discount</th><th className={th + " text-right"}>Amount</th></tr></thead>
          <tbody>{inv.items.map((l, i) => <tr key={l.id}><td className={td}>{i + 1}</td><td className={td}>{l.description}</td><td className={td}>{l.tooth ?? "—"}</td><td className={td}>{l.qty}</td><td className={td + " text-right tabular-nums"}>{money(l.unitPrice)}</td><td className={td + " text-right tabular-nums"}>{l.discount ? money(l.discount) : "—"}</td><td className={td + " text-right tabular-nums font-semibold"}>{money(l.qty * l.unitPrice - l.discount)}</td></tr>)}</tbody>
        </table>
        <div className="mt-2 flex items-start justify-between gap-6">
          <div className="pt-3">
            {qr && !inv.cancelled && <div className="flex items-center gap-3"><img src={qr} alt="UPI QR code" className="h-28 w-28" /><p className="text-[11.5px]">Scan to pay the balance by UPI<br /><b>{money(t.balance)}</b><br />{db.settings.clinic.upiId}</p></div>}
            {inv.cancelled && <p className="text-[12.5px] font-bold" style={{ color: "#B91C1C" }}>Cancelled: {inv.cancelReason}</p>}
          </div>
          <Totals rows={[["Subtotal", money(t.subtotal)], ["Discount", `− ${money(t.discount)}`], [`Tax (${inv.taxPct}%)`, money(t.tax)]]} grand={money(t.grand)} after={[["Amount Paid", money(t.paid)], ["Balance Due", money(t.balance)]]} />
        </div>
        {inv.payments.length > 0 && <><h2 className="mt-4 text-[13px] font-bold text-[#05605F]">Payments</h2><table className="w-full border-collapse"><tbody>{inv.payments.map((x) => <tr key={x.id}><td className={td}>{fmtDate(x.date)}</td><td className={td}>{x.receiptNo}</td><td className={td}>{x.mode}{x.ref ? ` · ${x.ref}` : ""}</td><td className={td + " text-right tabular-nums"}>{money(x.amount)}</td></tr>)}</tbody></table></>}
        <Signature label="Authorised signatory" />
      </>
    );
  } else if (kind === "receipt" && inv) {
    const pay = inv.payments.find((x) => x.id === id)!;
    const p = db.patients.find((x) => x.id === inv.patientId)!;
    const t = invoiceTotals(inv);
    docTitle = `Receipt ${pay.receiptNo}`;
    share = { phone: p.phone, text: `Receipt ${pay.receiptNo}: received ${money(pay.amount)} from ${p.name} (${p.opNumber}). ${location.href}` };
    content = (
      <>
        <Letterhead title="RECEIPT" number={pay.receiptNo} />
        <PatientBlock p={p} date={pay.date} />
        <p className="mt-6 text-[14px] leading-relaxed">Received with thanks from <b>{p.name}</b> (OP Number <b>{p.opNumber}</b>) the sum of <b className="text-[16px]">{money(pay.amount)}</b> by <b>{pay.mode}</b>{pay.ref ? ` (ref. ${pay.ref})` : ""} towards invoice <b>{inv.number}</b> dated {fmtDate(inv.date)}.</p>
        <Totals rows={[["Invoice total", money(t.grand)], ["Total paid to date", money(t.paid)]]} grand={money(t.balance)} grandLabel="Balance due" />
        <Signature label="Received by" />
      </>
    );
  } else if (kind === "consent") {
    const c = db.consents.find((x) => x.id === id);
    const p = c && db.patients.find((x) => x.id === c.patientId);
    if (c && p) {
      docTitle = `Consent — ${p.opNumber}`;
      content = (
        <>
          <Letterhead title="CONSENT FORM" />
          <PatientBlock p={p} date={c.signedAt.slice(0, 10)} />
          <h2 className="mt-5 text-[15px] font-bold">{c.title}</h2>
          <p className="mt-2 text-[13px] leading-relaxed">{c.body}</p>
          <p className="mt-3 text-[13px]">I, <b>{p.name}</b>, have read / have had explained to me the above, and I give my consent.</p>
          <div className="mt-8 flex items-end justify-between text-[12px]">
            <div className="text-center"><img src={c.signature} alt="Patient signature" className="mx-auto h-16" /><div className="w-56 border-t border-[#999] pt-1">Patient / guardian signature<br />{fmtDateTime(c.signedAt)}</div></div>
            <div className="w-48 border-t border-[#999] pt-1 text-center">Witness<br /><b>{c.witness || "—"}</b></div>
            <Signature />
          </div>
        </>
      );
    }
  }

  useEffect(() => {
    document.documentElement.classList.remove("dark"); // printouts are always light
  }, []);
  useEffect(() => {
    if (docTitle) document.title = docTitle;
    if (docTitle && id) mutate(() => {}, { action: "print", entity: "Printout", detail: docTitle });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docTitle]);

  return (
    <div className="min-h-screen bg-canvas py-6 print:bg-white print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center gap-2 px-3">
        <Link to="/" className="inline-flex h-11 items-center gap-2 rounded-ctl border border-line bg-card px-4 text-[14px] font-semibold"><ArrowLeft className="h-4 w-4" /> Dashboard</Link>
        <span className="text-[13px] text-muted">A4 · use “Save as PDF” in the print dialog to download</span>
        <div className="ml-auto flex gap-2">
          {share && <a href={waLink(share.phone, share.text)} target="_blank" rel="noreferrer" className="inline-flex h-11 items-center gap-2 rounded-ctl border border-line bg-card px-4 text-[14px] font-semibold"><MessageCircle className="h-4 w-4" /> WhatsApp</a>}
          <button onClick={() => window.print()} className="inline-flex h-11 items-center gap-2 rounded-ctl bg-primary px-4 text-[14px] font-semibold text-white"><Printer className="h-4 w-4" /> Print / PDF</button>
        </div>
      </div>
      <article className="a4 shadow-[0_10px_40px_rgba(0,0,0,.08)]" style={{ fontFamily: '"Manrope Variable", "Noto Sans Tamil", sans-serif' }}>{content}</article>
    </div>
  );
}

function Totals({ rows, grand, after, grandLabel = "Grand Total" }: { rows: [string, string][]; grand: string; after?: [string, string][]; grandLabel?: string }) {
  return (
    <table className="ml-auto mt-3 w-[80mm] border-collapse text-[12.5px]">
      <tbody>
        {rows.map(([k, v]) => <tr key={k}><td className="py-1 text-[#555]">{k}</td><td className="py-1 text-right tabular-nums">{v}</td></tr>)}
        <tr><td className="border-t-2 border-[#07767B] py-1.5 font-bold">{grandLabel}</td><td className="border-t-2 border-[#07767B] py-1.5 text-right text-[15px] font-bold tabular-nums" style={{ color: "#07767B" }}>{grand}</td></tr>
        {after?.map(([k, v]) => <tr key={k}><td className="py-1 font-semibold">{k}</td><td className="py-1 text-right font-semibold tabular-nums">{v}</td></tr>)}
      </tbody>
    </table>
  );
}
