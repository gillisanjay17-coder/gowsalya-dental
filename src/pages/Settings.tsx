import { useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Building2, Stethoscope, Hash, ListOrdered, Clock, Users, ToggleRight, ScrollText, DatabaseBackup, FileSignature, Plus, Trash2, Upload, Download, RotateCcw, Pill } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button, Card, CardHeader, Chip, Field, Input, Modal, Table, Tabs, Textarea, Toggle } from "@/components/ui";
import { SignaturePad } from "@/components/patient/Consent";
import { exportBackup, importBackup, mutate, resetDemoData, toast, useDb } from "@/lib/store";
import { MODULES, type Procedure, type Settings } from "@/lib/types";
import { cn, downloadFile, fmtDate, fmtDateTime, todayISO, uid } from "@/lib/utils";

type Tab = "clinic" | "doctor" | "numbering" | "procedures" | "consent" | "hours" | "users" | "modules" | "audit" | "data";

export function SettingsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get("tab") as Tab) || "clinic";
  const db = useDb((d) => d);
  const s = db.settings;
  const set = (fn: (x: Settings) => void, detail: string) => mutate((d) => fn(d.settings), { action: "update", entity: "Settings", detail });
  return (
    <div>
      <PageHeader crumbs={[{ label: "Others" }, { label: "Settings" }]} title="Settings" subtitle="Clinic profile, letterhead, numbering, masters, hours, users and modules" />
      <Tabs
        className="mb-4"
        value={tab}
        onChange={(t) => setParams({ tab: t })}
        tabs={[
          { value: "clinic", label: "Clinic profile", icon: Building2 },
          { value: "doctor", label: "Doctor & letterhead", icon: Stethoscope },
          { value: "numbering", label: "OP / Invoice numbers", icon: Hash },
          { value: "procedures", label: "Procedure Master", icon: ListOrdered },
          { value: "consent", label: "Consent templates", icon: FileSignature },
          { value: "hours", label: "Hours & holidays", icon: Clock },
          { value: "users", label: "Users & roles", icon: Users },
          { value: "modules", label: "Modules", icon: ToggleRight },
          { value: "audit", label: "Audit log", icon: ScrollText },
          { value: "data", label: "Backup & data", icon: DatabaseBackup },
        ]}
      />
      {tab === "clinic" && (
        <Card>
          <CardHeader icon={Building2} title="Clinic profile" subtitle="Shown on every printout. Replace the sample address and phone with the clinic's real details." />
          <div className="grid gap-4 md:grid-cols-2">
            <Field label="Clinic name"><Input value={s.clinic.name} onChange={(e) => set((x) => (x.clinic.name = e.target.value), "Clinic name")} /></Field>
            <Field label="Tagline"><Input value={s.clinic.tagline} onChange={(e) => set((x) => (x.clinic.tagline = e.target.value), "Tagline")} /></Field>
            <Field label="Address" className="md:col-span-2"><Textarea className="min-h-[64px]" value={s.clinic.address} onChange={(e) => set((x) => (x.clinic.address = e.target.value), "Address")} /></Field>
            <Field label="Phone"><Input value={s.clinic.phone} onChange={(e) => set((x) => (x.clinic.phone = e.target.value), "Phone")} /></Field>
            <Field label="Email"><Input value={s.clinic.email} onChange={(e) => set((x) => (x.clinic.email = e.target.value), "Email")} /></Field>
            <Field label="GSTIN (optional)"><Input value={s.clinic.gstin} onChange={(e) => set((x) => (x.clinic.gstin = e.target.value.toUpperCase()), "GSTIN")} /></Field>
            <Field label="UPI ID (for invoice QR)"><Input value={s.clinic.upiId} onChange={(e) => set((x) => (x.clinic.upiId = e.target.value), "UPI ID")} /></Field>
            <Field label="Default tax %" hint="Default 0%"><Input type="number" min={0} value={s.taxPct} onChange={(e) => set((x) => (x.taxPct = Number(e.target.value)), "Tax %")} /></Field>
          </div>
        </Card>
      )}
      {tab === "doctor" && <DoctorTab />}
      {tab === "numbering" && (
        <Card>
          <CardHeader icon={Hash} title="Numbering" subtitle="Numbers are generated automatically by a sequence, are unique, never editable and never reused. The running number restarts each year." />
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="OP Number prefix" hint={`Next: ${s.opPrefix}-${todayISO().slice(0, 4)}-${String((db.counters.op[todayISO().slice(0, 4)] || 0) + 1).padStart(5, "0")}`}><Input value={s.opPrefix} maxLength={6} onChange={(e) => set((x) => (x.opPrefix = e.target.value.toUpperCase().replace(/[^A-Z]/g, "")), "OP prefix")} /></Field>
            <Field label="Invoice prefix" hint={`Next: ${s.invPrefix}-${todayISO().slice(0, 4)}-${String((db.counters.inv[todayISO().slice(0, 4)] || 0) + 1).padStart(5, "0")}`}><Input value={s.invPrefix} maxLength={6} onChange={(e) => set((x) => (x.invPrefix = e.target.value.toUpperCase().replace(/[^A-Z]/g, "")), "Invoice prefix")} /></Field>
            <Field label="Estimate prefix"><Input value={s.estPrefix} maxLength={6} onChange={(e) => set((x) => (x.estPrefix = e.target.value.toUpperCase().replace(/[^A-Z]/g, "")), "Estimate prefix")} /></Field>
          </div>
          <p className="mt-4 rounded-[12px] bg-subtle p-3 text-[13px] text-muted">Changing a prefix only affects new numbers. Existing OP Numbers and invoices keep the number they were issued.</p>
        </Card>
      )}
      {tab === "procedures" && <ProceduresTab />}
      {tab === "consent" && (
        <div className="grid gap-4 md:grid-cols-2">
          {db.consentTemplates.map((c, i) => (
            <Card key={c.id}>
              <CardHeader icon={FileSignature} title={c.name} />
              <Textarea className="min-h-[140px]" value={c.body} onChange={(e) => mutate((d) => (d.consentTemplates[i].body = e.target.value), { action: "update", entity: "Consent template", detail: c.name })} />
            </Card>
          ))}
        </div>
      )}
      {tab === "hours" && (
        <Card>
          <CardHeader icon={Clock} title="Working hours, lunch break and holidays" subtitle="Appointment Booking blocks these times automatically" />
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Opens"><Input type="time" value={s.hours.start} onChange={(e) => set((x) => (x.hours.start = e.target.value), "Opening time")} /></Field>
            <Field label="Closes"><Input type="time" value={s.hours.end} onChange={(e) => set((x) => (x.hours.end = e.target.value), "Closing time")} /></Field>
            <Field label="Lunch from"><Input type="time" value={s.hours.lunchStart} onChange={(e) => set((x) => (x.hours.lunchStart = e.target.value), "Lunch start")} /></Field>
            <Field label="Lunch to"><Input type="time" value={s.hours.lunchEnd} onChange={(e) => set((x) => (x.hours.lunchEnd = e.target.value), "Lunch end")} /></Field>
          </div>
          <label className="mt-4 flex items-center gap-3 text-[14px] font-semibold"><Toggle label="Sundays closed" checked={s.sundayOff} onChange={(v) => set((x) => (x.sundayOff = v), "Sunday off")} /> Sundays closed</label>
          <HolidayEditor />
          <Field label="Session timeout (minutes)" className="mt-5 max-w-[220px]"><Input type="number" min={1} value={s.sessionTimeoutMin} onChange={(e) => set((x) => (x.sessionTimeoutMin = Math.max(1, Number(e.target.value))), "Session timeout")} /></Field>
        </Card>
      )}
      {tab === "users" && (
        <Card>
          <CardHeader icon={Users} title="Users and roles" subtitle="Enforced in Supabase with Row Level Security; switch users from the avatar menu in this demo" />
          <Table head={["User", "Role", "Access"]}>
            <tr><td className="font-semibold">Dr. Gowsalya</td><td><Chip tone="teal">Doctor (Admin)</Chip></td><td className="text-[13px]">Everything: clinical records, diagnosis, treatment, prescriptions, pricing, reports, settings</td></tr>
            <tr><td className="font-semibold">Reception</td><td><Chip tone="lavender">Receptionist</Chip></td><td className="text-[13px]">Patient Details (Step 1), Appointment Booking, Bill Generation, payments. Read-only Treatment Plan and Cost Estimation. No clinical notes, diagnosis or medical history details — alert badges stay visible.</td></tr>
          </Table>
        </Card>
      )}
      {tab === "modules" && (
        <Card>
          <CardHeader icon={ToggleRight} title="Modules" subtitle="Every (Recommended) feature can be turned off. The doctor's six required items are always on." />
          {[...new Set(MODULES.map((m) => m.group))].map((g) => (
            <div key={g} className="mb-5">
              <p className="mb-2 text-[12px] font-bold uppercase tracking-wider text-muted">{g}</p>
              <ul className="grid gap-2 md:grid-cols-2">
                {MODULES.filter((m) => m.group === g).map((m) => (
                  <li key={m.key} className="flex items-center justify-between rounded-[14px] border border-line px-4 py-3">
                    <span className="text-[14px] font-semibold">{m.label} <span className="text-[12px] font-medium text-muted">(Recommended)</span></span>
                    <Toggle label={m.label} checked={s.modules[m.key]} onChange={(v) => { set((x) => (x.modules[m.key] = v), `${m.label} ${v ? "on" : "off"}`); toast(`${m.label} turned ${v ? "on" : "off"}`); }} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </Card>
      )}
      {tab === "audit" && (
        <Card>
          <CardHeader icon={ScrollText} title="Audit log" subtitle="Every create/edit on clinical records — who, what, when" action={<Button size="sm" variant="secondary" icon={Download} onClick={() => downloadFile(`audit-${todayISO()}.csv`, [["When", "User", "Role", "Action", "Entity", "Patient", "Detail"], ...db.audit.map((a) => [fmtDateTime(a.at), a.user, a.role, a.action, a.entity, db.patients.find((p) => p.id === a.patientId)?.opNumber ?? "", a.detail])].map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n"))}>Export</Button>} />
          <Table head={["When", "User", "Action", "Record", "Patient", "Detail"]}>
            {db.audit.slice(0, 200).map((a) => (
              <tr key={a.id}>
                <td className="tnum whitespace-nowrap text-[12.5px]">{fmtDateTime(a.at)}</td>
                <td className="text-[13px]">{a.user}</td>
                <td><Chip tone={a.action === "create" ? "green" : a.action === "cancel" || a.action === "delete" ? "red" : "blue"}>{a.action}</Chip></td>
                <td className="text-[13px] font-semibold">{a.entity}</td>
                <td className="tnum text-[12.5px]">{db.patients.find((p) => p.id === a.patientId)?.opNumber ?? "—"}</td>
                <td className="max-w-[360px] text-[13px] text-muted">{a.detail}</td>
              </tr>
            ))}
          </Table>
        </Card>
      )}
      {tab === "data" && <DataTab />}
    </div>
  );
}

function DoctorTab() {
  const s = useDb((d) => d.settings);
  const [sig, setSig] = useState(false);
  const [draft, setDraft] = useState("");
  const set = (fn: (x: Settings) => void, detail: string) => mutate((d) => fn(d.settings), { action: "update", entity: "Settings", detail });
  return (
    <Card>
      <CardHeader icon={Stethoscope} title="Doctor & letterhead" subtitle="Printed on prescriptions, estimates, invoices and consent forms" />
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Doctor name"><Input value={s.doctor.name} onChange={(e) => set((x) => (x.doctor.name = e.target.value), "Doctor name")} /></Field>
        <Field label="Qualification"><Input value={s.doctor.qualification} onChange={(e) => set((x) => (x.doctor.qualification = e.target.value), "Qualification")} /></Field>
        <Field label="Registration no."><Input value={s.doctor.regNo} onChange={(e) => set((x) => (x.doctor.regNo = e.target.value), "Registration no.")} /></Field>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-4">
        <div className="grid h-20 w-48 place-items-center rounded-[12px] border border-dashed border-line bg-white">{s.doctor.signature ? <img src={s.doctor.signature} alt="Doctor's signature" className="max-h-16" /> : <span className="text-[12px] text-muted">No signature image</span>}</div>
        <Button variant="secondary" onClick={() => setSig(true)}>Draw signature</Button>
        {s.doctor.signature && <Button variant="ghost" onClick={() => set((x) => (x.doctor.signature = ""), "Signature removed")}>Remove</Button>}
      </div>
      <Modal open={sig} onClose={() => setSig(false)} title="Doctor's signature" footer={<><Button variant="secondary" onClick={() => setSig(false)}>Cancel</Button><Button disabled={!draft} onClick={() => { set((x) => (x.doctor.signature = draft), "Signature updated"); setSig(false); }}>Save</Button></>}>
        <SignaturePad onChange={setDraft} />
      </Modal>
    </Card>
  );
}

function ProceduresTab() {
  const procs = useDb((d) => d.procedures);
  const upd = (i: number, patch: Partial<Procedure>) => mutate((d) => Object.assign(d.procedures[i], patch), { action: "update", entity: "Procedure Master", detail: `${procs[i].name} ${Object.keys(patch).join(", ")}` });
  return (
    <Card>
      <CardHeader icon={ListOrdered} title="Procedure Master + prices" subtitle="Cost Estimation uses these prices automatically" action={<Button size="sm" icon={Plus} onClick={() => mutate((d) => d.procedures.push({ id: uid(), name: "New procedure", category: "Restorative", price: 0, sessions: 1, multiVisit: false }), { action: "create", entity: "Procedure Master", detail: "New procedure" })}>Add procedure</Button>} />
      <Table head={["Procedure", "Category", "Price (₹)", "Sessions", "Multi-visit"]}>
        {procs.map((p, i) => (
          <tr key={p.id}>
            <td><Input className="h-9" aria-label="Procedure name" value={p.name} onChange={(e) => upd(i, { name: e.target.value })} /></td>
            <td className="text-[13px]">{p.category}</td>
            <td><Input className="h-9 w-28 tnum" type="number" aria-label={`${p.name} price`} value={p.price} onChange={(e) => upd(i, { price: Number(e.target.value) })} /></td>
            <td><Input className="h-9 w-20 tnum" type="number" min={1} aria-label="Sessions" value={p.sessions} onChange={(e) => upd(i, { sessions: Number(e.target.value), multiVisit: Number(e.target.value) > 1 })} /></td>
            <td>{p.multiVisit ? <Chip tone="teal">Yes</Chip> : <span className="text-muted">No</span>}</td>
          </tr>
        ))}
      </Table>
      <p className="mt-3 flex items-center gap-2 text-[12.5px] text-muted"><Pill className="h-4 w-4" /> Medicine Master and Rx templates are under Medicine (Tablet).</p>
    </Card>
  );
}

function HolidayEditor() {
  const hol = useDb((d) => d.settings.holidays);
  const [d, setD] = useState("");
  const [n, setN] = useState("");
  return (
    <div className="mt-5">
      <p className="mb-2 text-[13px] font-semibold">Holidays</p>
      <ul className="mb-3 flex flex-wrap gap-2">
        {hol.map((h, i) => (
          <li key={h.date + i} className="flex items-center gap-2 rounded-full border border-line py-1 pl-3 pr-1 text-[13px]">
            <span className="tnum font-semibold">{fmtDate(h.date)}</span> {h.name}
            <button aria-label={`Remove ${h.name}`} className="grid h-7 w-7 place-items-center rounded-full hover:bg-down-bg hover:text-down" onClick={() => mutate((x) => x.settings.holidays.splice(i, 1), { action: "update", entity: "Settings", detail: `Holiday removed: ${h.name}` })}><Trash2 className="h-3.5 w-3.5" /></button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <Input type="date" className="w-[170px]" aria-label="Holiday date" value={d} onChange={(e) => setD(e.target.value)} />
        <Input className="w-[220px]" placeholder="e.g. Deepavali" aria-label="Holiday name" value={n} onChange={(e) => setN(e.target.value)} />
        <Button variant="secondary" icon={Plus} disabled={!d || !n} onClick={() => { mutate((x) => x.settings.holidays.push({ date: d, name: n }), { action: "update", entity: "Settings", detail: `Holiday added: ${n}` }); setD(""); setN(""); }}>Add holiday</Button>
      </div>
    </div>
  );
}

function DataTab() {
  const file = useRef<HTMLInputElement>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  return (
    <Card>
      <CardHeader icon={DatabaseBackup} title="Backup & data" subtitle="Export everything as JSON. In production, Supabase runs a daily backup." />
      <div className="flex flex-wrap gap-2">
        <Button icon={Download} onClick={() => { downloadFile(`gowsalya-dental-backup-${todayISO()}.json`, exportBackup(), "application/json"); toast("Backup downloaded"); }}>Download backup</Button>
        <input ref={file} type="file" accept="application/json" className="hidden" onChange={async (e) => { const f = e.target.files?.[0]; if (!f) return; try { importBackup(await f.text()); toast("Backup restored"); } catch (err) { toast(String((err as Error).message), "error"); } }} />
        <Button variant="secondary" icon={Upload} onClick={() => file.current?.click()}>Restore from backup</Button>
        <Button variant="secondary" icon={RotateCcw} className={cn("text-down")} onClick={() => setConfirmReset(true)}>Reset demo data</Button>
      </div>
      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset to demo data?" subtitle="This replaces every record in this browser with the 15 sample patients." footer={<><Button variant="secondary" onClick={() => setConfirmReset(false)}>Keep my data</Button><Button variant="danger" onClick={() => { resetDemoData(); setConfirmReset(false); toast("Demo data restored"); }}>Reset</Button></>}>
        <p className="text-[13.5px]">Download a backup first if you have entered real data.</p>
      </Modal>
    </Card>
  );
}
