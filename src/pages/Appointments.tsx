import { useMemo, useState, type DragEvent } from "react";
import { Link } from "react-router-dom";
import { CalendarPlus, ChevronLeft, ChevronRight, Ticket, MessageCircle, Phone, CalendarDays } from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button, Card, CardHeader, Chip, EmptyState, Modal, Segmented, Table } from "@/components/ui";
import { AlertBadges, ApptStatusChip, DateStrip, PatientLine } from "@/components/signature";
import { BookingModal, type BookingDefaults } from "@/components/patient/Booking";
import { getDb, mutate, toast, useDb } from "@/lib/store";
import { patientAlerts, slotProblem } from "@/lib/clinic";
import type { Appointment, ApptStatus } from "@/lib/types";
import { DOW, MONTHS, addDays, cn, fmtDate, fmtDateLong, fmtTime, fromMin, nowTimeHM, startOfWeek, toMin, todayISO, waLink, weekday } from "@/lib/utils";

type View = "Day" | "Week" | "Month" | "List";
const PX = 1.3; // px per minute

export function procTint(purpose: string) {
  const s = purpose.toLowerCase();
  if (/rct|root canal|pulpectomy|obturation/.test(s)) return { bg: "var(--kpi-lav)", line: "#9B7BF7" };
  if (/fill|composite|gic/.test(s)) return { bg: "var(--kpi-blue)", line: "#5B8DEF" };
  if (/extract|surgery|impaction|swelling/.test(s)) return { bg: "var(--kpi-rose)", line: "#F17A9B" };
  if (/scal|clean|check|review|consult/.test(s)) return { bg: "var(--up-bg)", line: "#5DC19E" };
  if (/crown|denture|bridge|implant/.test(s)) return { bg: "var(--kpi-butter)", line: "#E9B949" };
  if (/brace|ortho|aligner|whiten/.test(s)) return { bg: "var(--primary-soft)", line: "#07767B" };
  return { bg: "var(--subtle)", line: "#9CA3AF" };
}
const LEGEND = [["RCT", "rct"], ["Filling", "filling"], ["Extraction / surgery", "extraction"], ["Scaling / check-up", "scaling"], ["Crown / denture / implant", "crown"], ["Ortho / cosmetic", "braces"]] as const;

export function AppointmentsPage() {
  const db = useDb((d) => d);
  const s = db.settings;
  const t = todayISO();
  const [view, setView] = useState<View>("Week");
  const [date, setDate] = useState(t);
  const [booking, setBooking] = useState<BookingDefaults | null>(null);
  const [open, setOpen] = useState<Appointment | null>(null);
  const visible = (a: Appointment) => !a.deletedAt && a.status !== "Cancelled";

  const days = view === "Day" ? [date] : Array.from({ length: 7 }, (_, i) => addDays(startOfWeek(date), i));
  const start = toMin(s.hours.start);
  const end = toMin(s.hours.end);
  const slots = Array.from({ length: (end - start) / 15 }, (_, i) => start + i * 15);

  const move = (id: string, day: string, time: string) => {
    const d = getDb();
    const a = d.appointments.find((x) => x.id === id)!;
    const problem = slotProblem(d, { id, date: day, time, duration: a.duration }, d.settings);
    if (problem) {
      toast(problem, "error");
      return;
    }
    const p = d.patients.find((x) => x.id === a.patientId)!;
    mutate((dd) => {
      const x = dd.appointments.find((y) => y.id === id)!;
      x.date = day;
      x.time = time;
      if (!["Scheduled", "Confirmed"].includes(x.status)) x.status = "Scheduled";
    }, { action: "update", entity: "Appointment", detail: `Rescheduled to ${fmtDate(day)} ${fmtTime(time)} (drag)`, patientId: a.patientId });
    toast(`${p.name} moved to ${fmtDate(day)}, ${fmtTime(time)}`);
  };
  const onDrop = (e: DragEvent, day: string, time: string) => {
    e.preventDefault();
    const id = e.dataTransfer.getData("text/appt");
    if (id) move(id, day, time);
  };
  const shift = (n: number) => setDate(addDays(date, view === "Day" ? n : view === "Month" ? n * 30 : n * 7));

  const queueDay = view === "Day" ? date : t;
  const queue = db.appointments.filter((a) => a.date === queueDay && visible(a) && a.status !== "Rescheduled").sort((a, b) => a.time.localeCompare(b.time));
  const counts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const a of db.appointments) if (visible(a)) c[a.date] = (c[a.date] || 0) + 1;
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db.appointments]);

  const title = view === "Month" ? `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}` : view === "Day" ? fmtDateLong(date) : `${fmtDate(days[0])} – ${fmtDate(days[6])}`;

  return (
    <div>
      <PageHeader
        crumbs={[{ label: "Main Menu" }, { label: "Appointment Booking" }]}
        title="Appointment Booking"
        subtitle={`Working hours ${fmtTime(s.hours.start)} – ${fmtTime(s.hours.end)} · lunch ${fmtTime(s.hours.lunchStart)} – ${fmtTime(s.hours.lunchEnd)}${s.sundayOff ? " · Sundays closed" : ""} · drag an appointment to reschedule`}
        actions={<><Button variant="secondary" icon={Ticket} onClick={() => setBooking({ walkIn: true })}>Walk-in token</Button><Button icon={CalendarPlus} onClick={() => setBooking({ date: date >= t ? date : t })}>Book appointment</Button></>}
      />
      <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
        <Card className="min-w-0 p-4 md:p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <Button variant="secondary" size="icon" aria-label="Previous" icon={ChevronLeft} onClick={() => shift(-1)} />
            <Button variant="secondary" size="icon" aria-label="Next" icon={ChevronRight} onClick={() => shift(1)} />
            <Button variant="secondary" onClick={() => setDate(t)}>Today</Button>
            <h2 className="ml-1 text-[16px] font-semibold">{title}</h2>
            <div className="ml-auto"><Segmented label="View" value={view} onChange={setView} options={["Day", "Week", "Month", "List"]} /></div>
          </div>
          <div className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted">
            {LEGEND.map(([l, k]) => <span key={l} className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-[4px]" style={{ background: procTint(k).bg, border: `2px solid ${procTint(k).line}` }} />{l}</span>)}
          </div>

          {(view === "Day" || view === "Week") && (
            <div className="overflow-x-auto scrollbar-thin">
              <div className="grid min-w-[720px]" style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0,1fr))` }}>
                <div />
                {days.map((d) => {
                  const closed = (s.sundayOff && weekday(d) === 0) || s.holidays.some((h) => h.date === d);
                  return (
                    <button key={d} onClick={() => { setDate(d); setView("Day"); }} className={cn("mb-2 rounded-[12px] py-2 text-center", d === t ? "bg-primary text-white" : "hover:bg-subtle")}>
                      <span className={cn("block text-[11.5px] font-semibold", d === t ? "text-white/80" : "text-muted")}>{DOW[weekday(d)]}</span>
                      <span className="tnum block text-[16px] font-semibold">{Number(d.slice(8))}</span>
                      {closed && <span className={cn("block text-[10.5px] font-semibold", d === t ? "text-white/80" : "text-down")}>{s.holidays.find((h) => h.date === d)?.name || "Closed"}</span>}
                    </button>
                  );
                })}
                {/* time gutter */}
                <div className="relative" style={{ height: (end - start) * PX }}>
                  {slots.filter((m) => m % 60 === 0).map((m) => (
                    <span key={m} className="tnum absolute right-2 -translate-y-1/2 text-[11px] font-medium text-muted" style={{ top: (m - start) * PX }}>{fmtTime(fromMin(m)).replace(":00", "")}</span>
                  ))}
                </div>
                {days.map((d) => {
                  const closed = (s.sundayOff && weekday(d) === 0) || s.holidays.some((h) => h.date === d);
                  const list = db.appointments.filter((a) => a.date === d && visible(a) && a.status !== "Rescheduled");
                  return (
                    <div key={d} className={cn("relative border-l border-line", closed && "bg-[repeating-linear-gradient(135deg,var(--subtle),var(--subtle)_6px,transparent_6px,transparent_12px)]")} style={{ height: (end - start) * PX }}>
                      {slots.map((m) => {
                        const lunch = m >= toMin(s.hours.lunchStart) && m < toMin(s.hours.lunchEnd);
                        return (
                          <div
                            key={m}
                            onDragOver={(e) => !closed && !lunch && e.preventDefault()}
                            onDrop={(e) => onDrop(e, d, fromMin(m))}
                            onDoubleClick={() => !closed && !lunch && setBooking({ date: d, time: fromMin(m) })}
                            title={lunch ? "Lunch break" : closed ? "Closed" : `Double-click to book ${fmtTime(fromMin(m))}`}
                            className={cn("absolute inset-x-0 border-t", m % 60 === 0 ? "border-line" : "border-line/40", lunch && "bg-subtle")}
                            style={{ top: (m - start) * PX, height: 15 * PX }}
                          />
                        );
                      })}
                      {toMin(s.hours.lunchStart) >= start && <span className="pointer-events-none absolute inset-x-0 text-center text-[11px] font-semibold text-muted" style={{ top: (toMin(s.hours.lunchStart) - start) * PX + 6 }}>Lunch</span>}
                      {list.map((a) => {
                        const p = db.patients.find((x) => x.id === a.patientId)!;
                        const tint = procTint(a.purpose);
                        const dim = ["No-show", "Completed"].includes(a.status);
                        return (
                          <button
                            key={a.id}
                            draggable={!["Completed", "No-show"].includes(a.status)}
                            onDragStart={(e) => e.dataTransfer.setData("text/appt", a.id)}
                            onClick={() => setOpen(a)}
                            className={cn("absolute inset-x-1 overflow-hidden rounded-[10px] px-2 py-1 text-left transition-shadow hover:shadow-md", dim && "opacity-60")}
                            style={{ top: (toMin(a.time) - start) * PX + 1, height: Math.max(22, a.duration * PX - 2), background: tint.bg, borderLeft: `3px solid ${tint.line}` }}
                            aria-label={`${fmtTime(a.time)} ${p.name}, ${a.purpose}, ${a.status}`}
                          >
                            <span className="block truncate text-[12px] font-semibold">{p.name}{a.walkIn ? ` · #${a.token}` : ""}</span>
                            {a.duration >= 30 && <span className="block truncate text-[11px] text-fg/70">{fmtTime(a.time)} · {a.purpose}</span>}
                            {a.status === "No-show" && <span className="text-[10.5px] font-bold text-down">No-show</span>}
                          </button>
                        );
                      })}
                      {d === t && (() => {
                        const m = toMin(nowTimeHM());
                        return m >= start && m <= end ? <span className="pointer-events-none absolute inset-x-0 z-10 h-[2px] bg-down" style={{ top: (m - start) * PX }}><span className="absolute -left-1 -top-[3px] h-2 w-2 rounded-full bg-down" /></span> : null;
                      })()}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {view === "Month" && <MonthGrid date={date} onPick={(d) => { setDate(d); setView("Day"); }} />}

          {view === "List" && (
            <ListView onOpen={setOpen} from={startOfWeek(date)} />
          )}
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <DateStrip value={date} onChange={setDate} counts={counts} />
          </Card>
          <Card>
            <CardHeader title={queueDay === t ? "Today's queue" : `Queue · ${fmtDate(queueDay)}`} subtitle={`${queue.length} appointments`} />
            <ul className="space-y-1">
              {queue.map((a, i) => {
                const p = db.patients.find((x) => x.id === a.patientId)!;
                return (
                  <li key={a.id}>
                    <button onClick={() => setOpen(a)} className="flex w-full items-center gap-2 rounded-[12px] px-2 py-2 text-left hover:bg-subtle">
                      <span className="tnum grid h-7 w-7 shrink-0 place-items-center rounded-full bg-subtle text-[11.5px] font-bold">{a.token ?? i + 1}</span>
                      <PatientLine name={p.name} op={`${fmtTime(a.time)} · ${a.purpose}`} />
                      <span className="ml-auto shrink-0"><ApptStatusChip s={a.status} /></span>
                    </button>
                  </li>
                );
              })}
              {!queue.length && <EmptyState icon={CalendarDays} title="No appointments" action={<Button size="sm" onClick={() => setBooking({ date: queueDay })}>Book one</Button>} />}
            </ul>
          </Card>
        </div>
      </div>
      <BookingModal open={!!booking} onClose={() => setBooking(null)} defaults={booking ?? undefined} />
      <ApptDetails appt={open} onClose={() => setOpen(null)} onReschedule={(id) => { setOpen(null); setBooking({ editId: id }); }} />
    </div>
  );
}

function MonthGrid({ date, onPick }: { date: string; onPick: (d: string) => void }) {
  const db = useDb((d) => d);
  const first = `${date.slice(0, 8)}01`;
  const gridStart = startOfWeek(first);
  const t = todayISO();
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="pb-1 text-center text-[12px] font-semibold text-muted">{d}</div>)}
      {Array.from({ length: 42 }, (_, i) => addDays(gridStart, i)).map((d) => {
        const list = db.appointments.filter((a) => a.date === d && a.status !== "Cancelled" && a.status !== "Rescheduled");
        const inMonth = d.slice(0, 7) === date.slice(0, 7);
        return (
          <button key={d} onClick={() => onPick(d)} className={cn("flex min-h-[92px] flex-col gap-1 rounded-[12px] border p-1.5 text-left", inMonth ? "border-line bg-card" : "border-transparent bg-subtle/60 text-muted", d === t && "border-primary ring-1 ring-primary")}>
            <span className={cn("tnum text-[12.5px] font-semibold", d === t && "text-primary")}>{Number(d.slice(8))}</span>
            {list.slice(0, 3).map((a) => {
              const tint = procTint(a.purpose);
              return <span key={a.id} className="truncate rounded-[6px] px-1.5 py-0.5 text-[10.5px] font-semibold" style={{ background: tint.bg, borderLeft: `2px solid ${tint.line}` }}>{fmtTime(a.time).replace(":00", "")} {db.patients.find((p) => p.id === a.patientId)?.name.split(" ")[0]}</span>;
            })}
            {list.length > 3 && <span className="text-[10.5px] font-semibold text-muted">+{list.length - 3} more</span>}
          </button>
        );
      })}
    </div>
  );
}

function ListView({ onOpen, from }: { onOpen: (a: Appointment) => void; from: string }) {
  const db = useDb((d) => d);
  const list = db.appointments.filter((a) => a.date >= addDays(from, -7) && !a.deletedAt).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  return (
    <Table head={["Date", "Time", "Patient", "Purpose", "Duration", "Status"]}>
      {list.map((a) => {
        const p = db.patients.find((x) => x.id === a.patientId)!;
        return (
          <tr key={a.id} className="cursor-pointer hover:bg-subtle/60" onClick={() => onOpen(a)}>
            <td className="tnum font-semibold">{fmtDate(a.date)}</td>
            <td className="tnum">{fmtTime(a.time)}</td>
            <td><PatientLine name={p.name} op={p.opNumber} /></td>
            <td>{a.purpose}</td>
            <td className="tnum">{a.duration} min</td>
            <td><ApptStatusChip s={a.status} /></td>
          </tr>
        );
      })}
    </Table>
  );
}

const FLOW: ApptStatus[] = ["Scheduled", "Confirmed", "Checked-in", "In Chair", "Completed"];
function ApptDetails({ appt, onClose, onReschedule }: { appt: Appointment | null; onClose: () => void; onReschedule: (id: string) => void }) {
  const db = useDb((d) => d);
  const a = appt ? db.appointments.find((x) => x.id === appt.id) : undefined;
  if (!a) return null;
  const p = db.patients.find((x) => x.id === a.patientId)!;
  const set = (s: ApptStatus) => {
    mutate((d) => { d.appointments.find((x) => x.id === a.id)!.status = s; }, { action: "update", entity: "Appointment", detail: `${a.purpose} → ${s}`, patientId: p.id });
    toast(`Status: ${s}`);
  };
  const reminder = (db.settings.integrations.whatsapp?.config.template || "Hi {name}, your appointment is on {date} at {time}.").replace("{name}", p.name).replace("{date}", fmtDate(a.date)).replace("{time}", fmtTime(a.time));
  return (
    <Modal open onClose={onClose} title={a.purpose} subtitle={`${fmtDateLong(a.date)} · ${fmtTime(a.time)} · ${a.duration} min`} width={560}
      footer={<>
        {["Scheduled", "Confirmed"].includes(a.status) && <Button variant="secondary" onClick={() => onReschedule(a.id)}>Reschedule</Button>}
        {!["Completed", "Cancelled", "No-show"].includes(a.status) && <Button variant="secondary" onClick={() => { set("Cancelled"); onClose(); }}>Cancel appointment</Button>}
        <Link to={`/patients/${p.id}`}><Button>Open patient</Button></Link>
      </>}>
      <PatientLine name={p.name} op={p.opNumber} sub={p.phone} />
      <div className="mt-3"><AlertBadges alerts={patientAlerts(db, p.id)} /></div>
      <p className="mb-2 mt-5 text-[12px] font-bold uppercase tracking-wider text-muted">Status</p>
      <div className="flex flex-wrap gap-2">
        {FLOW.map((s) => <button key={s} onClick={() => set(s)} aria-pressed={a.status === s} className={cn("h-10 rounded-full border px-3.5 text-[13px] font-semibold", a.status === s ? "border-primary bg-primary text-white" : "border-line hover:border-primary/40")}>{s}</button>)}
        <button onClick={() => set("No-show")} aria-pressed={a.status === "No-show"} className={cn("h-10 rounded-full border px-3.5 text-[13px] font-semibold", a.status === "No-show" ? "border-down bg-down text-white" : "border-line text-down hover:border-down/40")}>No-show</button>
      </div>
      {a.notes && <p className="mt-4 rounded-[12px] bg-subtle p-3 text-[13px]">{a.notes}</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        <a href={waLink(p.phone, reminder)} target="_blank" rel="noreferrer"><Button size="sm" variant="secondary" icon={MessageCircle}>WhatsApp reminder</Button></a>
        <a href={`tel:+91${p.phone}`}><Button size="sm" variant="secondary" icon={Phone}>Call</Button></a>
        {a.walkIn && <Chip tone="lavender">Walk-in token #{a.token}</Chip>}
      </div>
    </Modal>
  );
}
