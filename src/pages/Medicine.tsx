import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Pill, Plus, Printer, Search, Package, FileText } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button, Card, CardHeader, Chip, EmptyState, Field, Input, Modal, Segmented, Select, Table, Tabs } from "@/components/ui";
import { MedicineCard, PatientLine } from "@/components/signature";
import { RxEditor } from "@/components/patient/Rx";
import { mutate, toast, useDb } from "@/lib/store";
import type { MedCategory, Medicine } from "@/lib/types";
import { fmtDate, todayISO, uid } from "@/lib/utils";

const CATS: MedCategory[] = ["Antibiotic", "Analgesic", "Anti-inflammatory", "Antiseptic", "Mouthwash", "Gel", "Antacid"];

export function MedicinePage() {
  const db = useDb((d) => d);
  const [tab, setTab] = useState<"rx" | "master" | "templates">("rx");
  const [rxOpen, setRxOpen] = useState(false);
  const [cat, setCat] = useState<"All" | MedCategory>("All");
  const [q, setQ] = useState("");
  const [edit, setEdit] = useState<Medicine | null>(null);
  const meds = useMemo(() => db.medicines.filter((m) => (cat === "All" || m.category === cat) && (!q || `${m.name} ${m.generic}`.toLowerCase().includes(q.toLowerCase()))), [db.medicines, cat, q]);
  const rxs = [...db.prescriptions].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
  const today = rxs.filter((r) => r.date === todayISO()).length;
  return (
    <div>
      <PageHeader crumbs={[{ label: "Doctor's Workflow" }, { label: "Medicine (Tablet)" }]} title="Medicine (Tablet)" subtitle={`${today} prescriptions issued today · allergy checks and medical alerts before every prescription`} actions={<Button icon={Plus} onClick={() => setRxOpen(true)}>New prescription</Button>} />
      <Tabs className="mb-4" value={tab} onChange={setTab} tabs={[{ value: "rx", label: "Prescriptions", icon: FileText }, { value: "master", label: "Medicine Master", icon: Package }, { value: "templates", label: "Rx Templates", icon: Pill }]} />
      {tab === "rx" && (
        <Card>
          {rxs.length ? (
            <Table head={["Date", "Patient", "Diagnosis", "Medicines", "Review", ""]}>
              {rxs.map((r) => {
                const p = db.patients.find((x) => x.id === r.patientId)!;
                return (
                  <tr key={r.id}>
                    <td className="tnum font-semibold">{fmtDate(r.date)}</td>
                    <td><Link to={`/patients/${p.id}?tab=medicine`}><PatientLine name={p.name} op={p.opNumber} /></Link></td>
                    <td className="max-w-[220px] text-[13px]">{r.diagnosis || "—"}</td>
                    <td className="max-w-[300px]"><div className="flex flex-wrap gap-1">{r.items.map((i) => <Chip key={i.id} tone="blue">{i.name} · {i.dosage}</Chip>)}</div></td>
                    <td className="tnum">{fmtDate(r.reviewDate)}</td>
                    <td><Link to={`/print/prescription/${r.id}`} target="_blank"><Button size="sm" variant="secondary" icon={Printer}>Print</Button></Link></td>
                  </tr>
                );
              })}
            </Table>
          ) : <EmptyState icon={Pill} title="No prescriptions yet" action={<Button size="sm" onClick={() => setRxOpen(true)}>Prescribe</Button>} />}
        </Card>
      )}
      {tab === "master" && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <div className="relative"><Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" /><Input className="w-[240px] pl-9" placeholder="Search medicine" aria-label="Search medicine" value={q} onChange={(e) => setQ(e.target.value)} /></div>
            <div className="flex flex-wrap gap-1.5">
              {(["All", ...CATS] as const).map((c) => (
                <button key={c} onClick={() => setCat(c)} aria-pressed={cat === c} className={`min-h-[36px] rounded-full border px-3 text-[13px] font-semibold ${cat === c ? "border-primary bg-primary text-white" : "border-line bg-card hover:border-primary/40"}`}>{c}</button>
              ))}
            </div>
            <Button className="ml-auto" variant="secondary" icon={Plus} onClick={() => setEdit({ id: "", name: "", generic: "", category: "Analgesic", strength: "", form: "Tablet", defaultDosage: "1-0-1", defaultTiming: "After Food", defaultDays: 3, price: 0, stock: null, allergyTags: [] })}>Add medicine</Button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
            {meds.map((m) => <MedicineCard key={m.id} m={m} onClick={() => setEdit(m)} />)}
          </div>
        </>
      )}
      {tab === "templates" && (
        <div className="grid gap-4 md:grid-cols-2">
          {db.rxTemplates.map((t) => (
            <Card key={t.id}>
              <CardHeader icon={Pill} title={t.name} subtitle={`${t.items.length} medicines`} />
              <ul className="space-y-1.5 text-[13.5px]">
                {t.items.map((i, k) => {
                  const m = db.medicines.find((x) => x.id === i.medicineId);
                  return <li key={k} className="flex justify-between gap-2"><span className="font-semibold">{m?.name} {m?.strength}</span><span className="tnum text-muted">{i.dosage} · {i.timing} · {i.days} d</span></li>;
                })}
              </ul>
              <p className="mt-3 rounded-[12px] bg-subtle p-3 text-[13px] text-muted">{t.advice}</p>
            </Card>
          ))}
        </div>
      )}
      <RxEditor open={rxOpen} onClose={() => setRxOpen(false)} />
      <MedicineForm med={edit} onClose={() => setEdit(null)} />
    </div>
  );
}

function MedicineForm({ med, onClose }: { med: Medicine | null; onClose: () => void }) {
  const [m, setM] = useState<Medicine | null>(med);
  useEffect(() => { setM(med); }, [med]);
  if (!med || !m) return null;
  const save = () => {
    mutate((d) => {
      if (m.id) Object.assign(d.medicines.find((x) => x.id === m.id)!, m);
      else d.medicines.push({ ...m, id: uid(), allergyTags: [m.generic.toLowerCase().split(/[^a-z]+/)[0]].filter(Boolean) });
    }, { action: m.id ? "update" : "create", entity: "Medicine Master", detail: m.name });
    toast("Medicine Master updated");
    onClose();
  };
  return (
    <Modal open onClose={onClose} title={m.id ? m.name : "Add medicine"} subtitle="Medicine Master" footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button disabled={!m.name || !m.generic} onClick={save}>Save</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" required><Input value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} /></Field>
        <Field label="Generic name" required><Input value={m.generic} onChange={(e) => setM({ ...m, generic: e.target.value })} /></Field>
        <Field label="Category"><Select value={m.category} onChange={(e) => setM({ ...m, category: e.target.value as MedCategory })} options={CATS} /></Field>
        <Field label="Form"><Select value={m.form} onChange={(e) => setM({ ...m, form: e.target.value as Medicine["form"] })} options={["Tablet", "Capsule", "Mouthwash", "Gel", "Syrup"]} /></Field>
        <Field label="Strength"><Input value={m.strength} onChange={(e) => setM({ ...m, strength: e.target.value })} /></Field>
        <Field label="Default dosage"><Select value={m.defaultDosage} onChange={(e) => setM({ ...m, defaultDosage: e.target.value })} options={["1-0-1", "1-1-1", "0-0-1", "1-0-0", "0-1-0", "SOS"]} /></Field>
        <Field label="Before / After Food"><Segmented label="Timing" value={m.defaultTiming} onChange={(v) => setM({ ...m, defaultTiming: v })} options={["Before Food", "After Food", "—"]} size="sm" /></Field>
        <Field label="Default days"><Input type="number" value={m.defaultDays} onChange={(e) => setM({ ...m, defaultDays: Number(e.target.value) })} /></Field>
        <Field label="Price (₹ per strip / pack)"><Input type="number" value={m.price} onChange={(e) => setM({ ...m, price: Number(e.target.value) })} /></Field>
        <Field label="Stock (optional)"><Input type="number" value={m.stock ?? ""} onChange={(e) => setM({ ...m, stock: e.target.value === "" ? null : Number(e.target.value) })} /></Field>
        <Field label="Allergy tags" hint="Comma separated — used for allergy warnings" className="sm:col-span-2"><Input value={m.allergyTags.join(", ")} onChange={(e) => setM({ ...m, allergyTags: e.target.value.split(/,\s*/).filter(Boolean).map((x) => x.toLowerCase()) })} /></Field>
      </div>
    </Modal>
  );
}
