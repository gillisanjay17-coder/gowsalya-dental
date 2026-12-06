import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Download, Search, UserPlus, Users, X } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Avatar, Button, Card, EmptyState, Input, Select, Table } from "@/components/ui";
import { AlertBadges } from "@/components/signature";
import { useDb, useSession } from "@/lib/store";
import { activePlan, lastVisit, nextAppointment, patientAlerts, patientBalance, planProgress } from "@/lib/clinic";
import { addDays, cn, downloadFile, fmtDate, fmtTime, money, toCSV, todayISO } from "@/lib/utils";

export function PatientsPage() {
  const db = useDb((d) => d);
  const nav = useNavigate();
  const { role } = useSession();
  const [q, setQ] = useState("");
  const [age, setAge] = useState("");
  const [visit, setVisit] = useState("");
  const [balance, setBalance] = useState("");
  const [alert, setAlert] = useState("");
  const [status, setStatus] = useState("");

  const rows = useMemo(() => {
    const t = todayISO();
    const s = q.trim().toLowerCase();
    return db.patients
      .filter((p) => !p.deletedAt)
      .map((p) => {
        const plan = activePlan(db, p.id);
        const g = planProgress(plan);
        return {
          p,
          alerts: patientAlerts(db, p.id),
          bal: patientBalance(db, p.id),
          last: lastVisit(db, p.id),
          next: nextAppointment(db, p.id),
          tstatus: !g.total ? "No plan" : g.completed === g.total ? "Completed" : g.inProgress || g.completed ? "In Progress" : "Planned",
        };
      })
      .filter(({ p }) => !s || p.name.toLowerCase().includes(s) || p.opNumber.toLowerCase().includes(s) || p.phone.includes(s.replace(/\D/g, "") || "~"))
      .filter(({ p }) => !age || (age === "child" ? p.age < 18 : age === "adult" ? p.age >= 18 && p.age < 60 : p.age >= 60))
      .filter(({ last }) => !visit || (last && last >= addDays(t, visit === "7" ? -7 : visit === "30" ? -30 : -180)) || (visit === "old" && (!last || last < addDays(t, -180))))
      .filter(({ bal }) => !balance || (balance === "due" ? bal > 0 : bal === 0))
      .filter(({ alerts }) => !alert || (alert === "yes" ? alerts.length > 0 : alerts.length === 0))
      .filter(({ tstatus }) => !status || tstatus === status)
      .sort((a, b) => b.p.opNumber.localeCompare(a.p.opNumber));
  }, [db, q, age, visit, balance, alert, status]);

  const anyFilter = q || age || visit || balance || alert || status;
  const clear = () => { setQ(""); setAge(""); setVisit(""); setBalance(""); setAlert(""); setStatus(""); };

  return (
    <div>
      <PageHeader
        crumbs={[{ label: "Patients" }]}
        title="Patients"
        subtitle={`${db.patients.length} registered patients · OP Numbers are generated automatically and never reused`}
        actions={
          <>
            {role === "doctor" && (
              <Button variant="secondary" icon={Download} onClick={() => downloadFile(`patients-${todayISO()}.csv`, toCSV([["OP Number", "Name", "Age", "Gender", "Phone", "Last Visit", "Next Appointment", "Balance"], ...rows.map((r) => [r.p.opNumber, r.p.name, r.p.age, r.p.gender, r.p.phone, fmtDate(r.last), r.next ? fmtDate(r.next.date) : "", r.bal])]))}>Export CSV</Button>
            )}
            <Link to="/patients/new"><Button icon={UserPlus}>New Patient</Button></Link>
          </>
        }
      />
      <Card className="p-4 md:p-5">
        <div className="grid gap-2 md:grid-cols-[1.6fr_repeat(5,1fr)_auto]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input className="pl-9" placeholder="Search OP Number, name or phone" aria-label="Search patients" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <Select aria-label="Age" value={age} onChange={(e) => setAge(e.target.value)} placeholder="Any age" options={[{ value: "child", label: "Under 18" }, { value: "adult", label: "18 – 59" }, { value: "senior", label: "60+" }]} />
          <Select aria-label="Last visit" value={visit} onChange={(e) => setVisit(e.target.value)} placeholder="Any last visit" options={[{ value: "7", label: "Last 7 days" }, { value: "30", label: "Last 30 days" }, { value: "180", label: "Last 6 months" }, { value: "old", label: "Over 6 months" }]} />
          <Select aria-label="Balance" value={balance} onChange={(e) => setBalance(e.target.value)} placeholder="Any balance" options={[{ value: "due", label: "Balance due" }, { value: "clear", label: "No dues" }]} />
          <Select aria-label="Medical alert" value={alert} onChange={(e) => setAlert(e.target.value)} placeholder="Medical alert: any" options={[{ value: "yes", label: "Has medical alert" }, { value: "no", label: "No alerts" }]} />
          <Select aria-label="Treatment status" value={status} onChange={(e) => setStatus(e.target.value)} placeholder="Any treatment" options={["Planned", "In Progress", "Completed", "No plan"]} />
          {anyFilter ? <Button variant="ghost" icon={X} onClick={clear}>Clear</Button> : <span />}
        </div>
      </Card>
      <Card className="mt-4">
        {rows.length ? (
          <Table head={["Patient", "OP Number", "Age / Gender", "Phone", "Last Visit", "Next Appointment", "Balance", "Medical alerts"]}>
            {rows.map(({ p, alerts, bal, last, next }) => (
              <tr key={p.id} className="cursor-pointer hover:bg-subtle/60" onClick={() => nav(`/patients/${p.id}`)}>
                <td>
                  <Link to={`/patients/${p.id}`} className="flex items-center gap-3" onClick={(e) => e.stopPropagation()}>
                    <Avatar name={p.name} size={36} />
                    <span className="font-semibold">{p.name}</span>
                  </Link>
                </td>
                <td className="tnum font-semibold text-primary">{p.opNumber}</td>
                <td className="tnum">{p.age} · {p.gender[0]}</td>
                <td className="tnum">{p.phone}</td>
                <td className="tnum">{fmtDate(last)}</td>
                <td className="tnum">{next ? `${fmtDate(next.date)} · ${fmtTime(next.time)}` : <span className="text-muted">—</span>}</td>
                <td className={cn("tnum font-semibold", bal > 0 ? "text-down" : "text-muted")}>{money(bal)}</td>
                <td className="max-w-[240px]"><AlertBadges alerts={alerts} size="sm" max={2} /></td>
              </tr>
            ))}
          </Table>
        ) : (
          <EmptyState icon={Users} title="No patients match these filters" action={anyFilter ? <Button size="sm" variant="secondary" onClick={clear}>Clear filters</Button> : <Link to="/patients/new"><Button size="sm">Register a patient</Button></Link>} />
        )}
      </Card>
    </div>
  );
}
