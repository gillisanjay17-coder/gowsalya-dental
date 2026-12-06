import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Check, ChevronLeft, ChevronRight, UserRound, HeartPulse, MessageSquareText, ScanFace, Stethoscope, Lock, AlertTriangle, Hash, Plus, Trash2,
  Save, Printer, CloudCheck, Info,
} from "lucide-react";
import { PageHeader } from "@/components/layout/AppShell";
import { Button, Card, CardHeader, Chip, ChipPicker, Field, Input, Segmented, Select, Textarea, Toggle, YesNo } from "@/components/ui";
import { AlertBadges } from "@/components/signature";
import { ToothChart, LegendSwatch } from "@/components/dental/ToothChart";
import { AttachmentsPanel } from "@/components/patient/Attachments";
import { getDb, mutate, nextNumber, toast, useDb, useSession } from "@/lib/store";
import { latestCaseSheet, patientAlerts } from "@/lib/clinic";
import { emptyExam } from "@/lib/seed";
import { DIAGNOSIS_PICKS, FINDINGS, FINDING_ORDER, dmft, examSummary, teethPresent, teethWith, toothLabel, toothName } from "@/lib/dental";
import { CONDITIONS, type CaseSheet, type ClinicalExam, type ConditionKey, type FindingType, type Patient } from "@/lib/types";
import { ageFromDob, cn, fmtDate, safeStorage, todayISO, uid } from "@/lib/utils";

const STEPS = [
  { n: 1, label: "Patient Details", icon: UserRound },
  { n: 2, label: "Past Medical History", icon: HeartPulse },
  { n: 3, label: "Dental History", icon: MessageSquareText },
  { n: 4, label: "Clinical Examination", icon: ScanFace },
  { n: 5, label: "Provisional Diagnosis", icon: Stethoscope },
] as const;
type StepN = 1 | 2 | 3 | 4 | 5;

/* ---------------- Step 1 schema ---------------- */
const step1Schema = z
  .object({
    name: z.string().trim().min(2, "Name is required"),
    dob: z.string().optional(),
    age: z.number({ error: "Age is required" }).int().min(0, "Age is required").max(120, "Check the age"),
    gender: z.enum(["Male", "Female", "Other"]),
    occupation: z.string().optional(),
    maritalStatus: z.enum(["Single", "Married", "Divorced", "Widowed"]),
    phone: z.string().regex(/^[6-9]\d{9}$/, "Enter a 10-digit Indian mobile number"),
    door: z.string().optional(),
    area: z.string().optional(),
    city: z.string().optional(),
    district: z.string().optional(),
    state: z.string().optional(),
    pin: z.string().regex(/^(\d{6})?$/, "PIN code must be 6 digits").optional(),
    emergencyName: z.string().optional(),
    emergencyPhone: z.string().regex(/^([6-9]\d{9})?$/, "10-digit mobile").optional(),
    guardianName: z.string().optional(),
    referredBy: z.string().optional(),
    consentToStore: z.literal(true, { error: "The patient's consent is required to store records" }),
  });
type Step1 = z.infer<typeof step1Schema>;

const DRAFT_KEY = "gdc-new-patient-draft";

function toForm(p?: Patient): Partial<Step1> {
  if (!p) return { gender: "Female", maritalStatus: "Married", state: "Tamil Nadu" } as Partial<Step1>;
  return {
    name: p.name, dob: p.dob || "", age: p.age, gender: p.gender, occupation: p.occupation, maritalStatus: p.maritalStatus, phone: p.phone,
    door: p.address.door, area: p.address.area, city: p.address.city, district: p.address.district, state: p.address.state, pin: p.address.pin,
    emergencyName: p.emergencyName, emergencyPhone: p.emergencyPhone, guardianName: p.guardianName, referredBy: p.referredBy, consentToStore: p.consentToStore as true,
  };
}

function Step1Form({ patient, onRegistered, onSaved }: { patient?: Patient; onRegistered: (id: string) => void; onSaved: () => void }) {
  const modules = useDb((d) => d.settings.modules);
  const draft = !patient ? (() => { try { return JSON.parse(safeStorage.get(DRAFT_KEY) || "null"); } catch { return null; } })() : null;
  const form = useForm<Step1>({ resolver: zodResolver(step1Schema), defaultValues: (draft || toForm(patient)) as Step1, mode: "onBlur" });
  const { register, handleSubmit, watch, setValue, formState: { errors } } = form;
  const phone = watch("phone");
  const dob = watch("dob");
  const age = watch("age");
  const dup = useDb((d) => (phone && phone.length === 10 ? d.patients.find((p) => p.phone === phone && p.id !== patient?.id && !p.deletedAt) : undefined));
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    if (dob) setValue("age", ageFromDob(dob), { shouldValidate: true });
  }, [dob, setValue]);

  // Autosave: new patient → local draft until registered; existing patient → save valid changes.
  useEffect(() => {
    const sub = watch((values) => {
      if (!patient) {
        safeStorage.set(DRAFT_KEY, JSON.stringify(values));
        setSavedAt(new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }));
        return;
      }
      const parsed = step1Schema.safeParse(values);
      if (parsed.success) {
        savePatient(patient.id, parsed.data, false);
        setSavedAt(new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }));
      }
    });
    return () => sub.unsubscribe();
  }, [watch, patient]);

  const submit = handleSubmit((v) => {
    if (patient) {
      savePatient(patient.id, v, true);
      onSaved();
      return;
    }
    let newId = "";
    let op = "";
    mutate(
      (d) => {
        const now = new Date().toISOString();
        const t = todayISO();
        op = nextNumber(d, "op");
        newId = uid();
        d.patients.push({
          id: newId, createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, opNumber: op, name: v.name.trim(), dob: v.dob || undefined, age: v.age, gender: v.gender,
          occupation: v.occupation || "", maritalStatus: v.maritalStatus, phone: v.phone,
          address: { door: v.door || "", area: v.area || "", city: v.city || "", district: v.district || "", state: v.state || "Tamil Nadu", pin: v.pin || "" },
          emergencyName: v.emergencyName, emergencyPhone: v.emergencyPhone, guardianName: v.guardianName, referredBy: v.referredBy, registeredAt: t, consentToStore: true,
        });
        const visitId = uid();
        d.visits.push({ id: visitId, createdAt: now, updatedAt: now, createdBy: "", patientId: newId, visitNo: 1, date: t });
        d.caseSheets.push(newCaseSheet(newId, visitId));
      },
      { action: "create", entity: "Patient", detail: `Registered ${v.name}` },
    );
    // record OP in audit with the patient id
    mutate(() => {}, { action: "create", entity: "OP Number", detail: `${op} issued to ${v.name}`, patientId: newId });
    safeStorage.remove(DRAFT_KEY);
    toast(`Registered · OP Number ${op}`);
    onRegistered(newId);
  });

  const err = (k: keyof Step1) => errors[k]?.message as string | undefined;
  return (
    <form onSubmit={submit} noValidate>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Field label="Name" required error={err("name")} htmlFor="name"><Input id="name" autoComplete="off" {...register("name")} placeholder="Patient's full name" /></Field>
        <Field label="Date of Birth" hint="Age is calculated automatically" htmlFor="dob"><Input id="dob" type="date" max={todayISO()} {...register("dob")} /></Field>
        <Field label="Age" required error={err("age")} htmlFor="age"><Input id="age" type="number" inputMode="numeric" min={0} max={120} {...register("age", { valueAsNumber: true })} readOnly={!!dob} /></Field>
        <Field label="Gender">
          <Segmented label="Gender" value={watch("gender")} onChange={(v) => setValue("gender", v as Step1["gender"], { shouldDirty: true })} options={["Male", "Female", "Other"]} />
        </Field>
        <Field label="Occupation" htmlFor="occ"><Input id="occ" list="occupations" {...register("occupation")} placeholder="e.g. School Teacher" /></Field>
        <Field label="Marital Status" htmlFor="ms"><Select id="ms" {...register("maritalStatus")} options={["Single", "Married", "Divorced", "Widowed"]} /></Field>
        <Field label="Phone Number" required error={err("phone")} hint={dup ? undefined : "10-digit mobile"} htmlFor="phone">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[14px] text-muted">+91</span>
            <Input id="phone" inputMode="numeric" maxLength={10} className="pl-11 tnum" {...register("phone", { onChange: (e) => (e.target.value = e.target.value.replace(/\D/g, "")) })} />
          </div>
          {dup && (
            <p className="flex items-center gap-1.5 rounded-[10px] bg-warn-bg px-2.5 py-1.5 text-[12.5px] font-semibold text-warn" role="status">
              <AlertTriangle className="h-4 w-4" /> Same number as <Link className="underline" to={`/patients/${dup.id}`}>{dup.name} ({dup.opNumber})</Link>. Family members may share a phone.
            </p>
          )}
        </Field>
      </div>

      <h4 className="mt-7 text-[14px] font-semibold">Address</h4>
      <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Field label="Door No / Street" htmlFor="door"><Input id="door" {...register("door")} /></Field>
        <Field label="Area" htmlFor="area"><Input id="area" {...register("area")} /></Field>
        <Field label="City" htmlFor="city"><Input id="city" {...register("city")} list="cities" /></Field>
        <Field label="District" htmlFor="district"><Input id="district" {...register("district")} list="districts" /></Field>
        <Field label="State" htmlFor="state"><Input id="state" {...register("state")} /></Field>
        <Field label="PIN" error={err("pin")} htmlFor="pin"><Input id="pin" inputMode="numeric" maxLength={6} className="tnum" {...register("pin")} /></Field>
      </div>

      {(modules.emergencyContact || modules.referredBy) && (
        <>
          <h4 className="mt-7 flex items-center gap-2 text-[14px] font-semibold">Other details <Chip tone="neutral">Recommended</Chip></h4>
          <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {modules.emergencyContact && (
              <>
                <Field label="Emergency contact name" htmlFor="en"><Input id="en" {...register("emergencyName")} /></Field>
                <Field label="Emergency contact phone" error={err("emergencyPhone")} htmlFor="ep"><Input id="ep" inputMode="numeric" maxLength={10} {...register("emergencyPhone")} /></Field>
                {Number(age) < 18 && <Field label="Guardian name (under 18)" htmlFor="gn"><Input id="gn" {...register("guardianName")} /></Field>}
              </>
            )}
            {modules.referredBy && (
              <Field label="Referred By" htmlFor="rb"><Select id="rb" {...register("referredBy")} placeholder="—" options={["Google", "Friend", "Family", "Patient referral", "Doctor referral", "Instagram", "Walk-in", "Other"]} /></Field>
            )}
          </div>
        </>
      )}

      <div className="mt-7 flex flex-wrap items-start justify-between gap-4 rounded-[14px] border border-line bg-subtle p-4">
        <label className="flex max-w-xl cursor-pointer items-start gap-3 text-[13.5px]">
          <input type="checkbox" className="mt-0.5 h-5 w-5 accent-[var(--primary)]" {...register("consentToStore")} />
          <span>
            <span className="font-semibold">Consent to store records <span className="text-down">*</span></span>
            <span className="block text-muted">The patient agrees that Gowsalya Dental Care may store their medical and dental records securely.</span>
            {err("consentToStore") && <span className="mt-1 block font-semibold text-down">{err("consentToStore")}</span>}
          </span>
        </label>
        <div className="text-[12.5px] text-muted">
          Registration Date: <span className="font-semibold text-fg">{fmtDate(patient?.registeredAt || todayISO())}</span>
        </div>
      </div>

      <datalist id="occupations">{["Student", "Homemaker", "School Teacher", "Farmer", "Software Engineer", "Business", "Driver", "Retired", "Nurse", "Shop Owner"].map((o) => <option key={o} value={o} />)}</datalist>
      <datalist id="cities">{["Coimbatore", "Chennai", "Madurai", "Tiruchirappalli", "Salem", "Tiruppur", "Erode", "Vellore", "Thoothukudi", "Tirunelveli"].map((o) => <option key={o} value={o} />)}</datalist>
      <datalist id="districts">{["Coimbatore", "Chennai", "Madurai", "Tiruchirappalli", "Salem", "Tiruppur", "Erode", "Vellore", "Thoothukudi", "Tirunelveli", "Kanyakumari", "Thanjavur"].map((o) => <option key={o} value={o} />)}</datalist>

      <div className="mt-6 flex flex-wrap items-center justify-end gap-3">
        {savedAt && <span className="mr-auto flex items-center gap-1.5 text-[12.5px] text-muted"><CloudCheck className="h-4 w-4 text-up" /> {patient ? "Saved" : "Draft saved"} {savedAt}</span>}
        <Button type="submit" icon={patient ? Save : Hash}>{patient ? "Save & continue" : "Register & generate OP Number"}</Button>
      </div>
    </form>
  );
}

function savePatient(id: string, v: Step1, log: boolean) {
  mutate(
    (d) => {
      const p = d.patients.find((x) => x.id === id);
      if (!p) return;
      Object.assign(p, {
        name: v.name.trim(), dob: v.dob || undefined, age: v.age, gender: v.gender, occupation: v.occupation || "", maritalStatus: v.maritalStatus, phone: v.phone,
        address: { door: v.door || "", area: v.area || "", city: v.city || "", district: v.district || "", state: v.state || "Tamil Nadu", pin: v.pin || "" },
        emergencyName: v.emergencyName, emergencyPhone: v.emergencyPhone, guardianName: v.guardianName, referredBy: v.referredBy, updatedAt: new Date().toISOString(),
      });
      const cs = latestCaseSheet(d, id);
      if (cs) cs.steps[1] = true;
    },
    log ? { action: "update", entity: "Patient Details", detail: `Updated ${v.name}`, patientId: id } : undefined,
  );
}

export function newCaseSheet(patientId: string, visitId: string, from?: CaseSheet): CaseSheet {
  const now = new Date().toISOString();
  const conds = Object.fromEntries(CONDITIONS.map((c) => [c.key, { yes: false, note: "" }])) as CaseSheet["medical"]["conditions"];
  return {
    id: uid(), createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, patientId, visitId,
    medical: from ? structuredClone(from.medical) : { conditions: conds, allergies: "", currentMedications: "", pregnancy: "" },
    dental: {
      chiefComplaint: "",
      hpi: { onset: "", duration: "", painType: [], triggers: [], relieving: "", swelling: false, notes: "" },
      past: from ? structuredClone(from.dental.past) : { procedures: [], lastVisit: "", habits: [], brushing: "", notes: "" },
    },
    exam: from ? { ...structuredClone(from.exam), vitals: {} } : emptyExam(),
    diagnoses: [],
    steps: { 1: true, 2: !!from, 3: false, 4: false, 5: false },
  };
}

/* ---------------- Editor ---------------- */
export function CaseSheetEditor() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const nav = useNavigate();
  const { role } = useSession();
  const patient = useDb((d) => d.patients.find((p) => p.id === id));
  const stored = useDb((d) => (id ? latestCaseSheet(d, id) : undefined));
  const visit = useDb((d) => (stored ? d.visits.find((v) => v.id === stored.visitId) : undefined));
  const alerts = useDb((d) => (id ? patientAlerts(d, id) : []));
  const modules = useDb((d) => d.settings.modules);
  const step = (Math.min(5, Math.max(1, Number(params.get("step")) || 1)) as StepN);
  const setStep = (n: StepN) => setParams({ step: String(n) }, { replace: false });
  const locked = (n: StepN) => (role === "receptionist" && n > 1) || (!patient && n > 1);

  // Local working copy with debounced autosave on every field change
  const [cs, setCs] = useState<CaseSheet | undefined>(stored);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const firstLoad = useRef(true);
  useEffect(() => {
    setCs(stored);
    firstLoad.current = true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stored?.id]);
  useEffect(() => {
    if (!cs) return;
    if (firstLoad.current) {
      firstLoad.current = false;
      return;
    }
    const t = setTimeout(() => {
      mutate((d) => {
        const i = d.caseSheets.findIndex((x) => x.id === cs.id);
        if (i >= 0) d.caseSheets[i] = { ...cs, updatedAt: new Date().toISOString() };
        // coalesce autosave audit entries
        const last = d.audit[0];
        const detail = `Case sheet (Visit ${visit?.visitNo ?? 1}) — ${STEPS[step - 1].label}`;
        if (last && last.entity === "Case Sheet" && last.patientId === cs.patientId && last.detail === detail && Date.now() - new Date(last.at).getTime() < 5 * 60_000) last.at = new Date().toISOString();
        else d.audit.unshift({ id: uid(), at: new Date().toISOString(), user: getSessionUser(), role, action: "update", entity: "Case Sheet", detail, patientId: cs.patientId });
      });
      setSavedAt(new Date().toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }));
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cs]);

  const up = (fn: (c: CaseSheet) => void) => setCs((c) => {
    if (!c) return c;
    const n = structuredClone(c);
    fn(n);
    return n;
  });

  const stepValid = (n: StepN): string | null => {
    if (!cs) return null;
    if (n === 2 && cs.medical.conditions.others.yes && !cs.medical.conditions.others.note.trim()) return "“Others” is selected — please write the note. It is shown on the dashboard.";
    if (n === 3 && !cs.dental.chiefComplaint.trim()) return "Chief Complaint is required.";
    if (n === 5 && !cs.diagnoses.some((d) => d.kind === "provisional")) return "Add at least one provisional diagnosis.";
    return null;
  };
  const next = () => {
    if (!cs) return;
    const problem = stepValid(step);
    if (problem) {
      toast(problem, "error");
      return;
    }
    up((c) => (c.steps[step] = true));
    toast(`${STEPS[step - 1].label} saved`);
    if (step < 5) setStep((step + 1) as StepN);
    else nav(`/patients/${id}`);
  };

  const title = patient ? `Case Sheet — ${patient.name}` : "New Patient — Case Sheet";
  return (
    <div>
      <PageHeader
        crumbs={patient ? [{ label: "Patients", to: "/patients" }, { label: `${patient.name} · ${patient.opNumber}`, to: `/patients/${patient.id}` }, { label: "Case Sheet" }] : [{ label: "Patients", to: "/patients" }, { label: "New Patient" }]}
        title={title}
        subtitle={patient ? <>Visit {visit?.visitNo ?? 1} · {fmtDate(visit?.date)} · fills in about 3 minutes between patients — every change autosaves.</> : "Step 1 registers the patient and generates the OP Number automatically."}
        actions={patient && role === "doctor" ? <Link to={`/print/case-sheet/${patient.id}`} target="_blank"><Button variant="secondary" icon={Printer}>Print case sheet</Button></Link> : undefined}
      />

      {patient && (
        <div className="card mb-4 flex flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3.5 fade-up">
          <div className="flex items-center gap-2">
            <span className="text-[12px] font-semibold text-muted">OP Number</span>
            <span className="tnum rounded-full bg-primary-soft px-3 py-1 text-[13.5px] font-bold text-primary" title="Generated automatically — cannot be edited">{patient.opNumber}</span>
            <Lock className="h-3.5 w-3.5 text-muted" aria-label="Not editable" />
          </div>
          <div className="text-[13.5px]"><span className="font-semibold">{patient.name}</span> <span className="text-muted">· {patient.age} y · {patient.gender}</span></div>
          <AlertBadges alerts={alerts} />
        </div>
      )}

      {/* Stepper */}
      <ol className="mb-4 grid grid-cols-5 gap-2" aria-label="Case sheet steps">
        {STEPS.map((s) => {
          const done = !!cs?.steps[s.n as StepN] || (s.n === 1 && !!patient);
          const active = step === s.n;
          const isLocked = locked(s.n as StepN);
          return (
            <li key={s.n}>
              <button
                disabled={isLocked}
                onClick={() => setStep(s.n as StepN)}
                aria-current={active ? "step" : undefined}
                className={cn(
                  "flex h-full w-full items-center gap-2.5 rounded-[16px] border p-2.5 text-left transition-colors md:p-3",
                  active ? "border-primary bg-card ring-2 ring-primary/20" : "border-line bg-card hover:border-primary/40",
                  isLocked && "opacity-55",
                )}
              >
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-full text-[13px] font-bold", done ? "bg-secondary text-[#0b3b2c]" : active ? "bg-primary text-white" : "bg-subtle text-muted")}>
                  {isLocked ? <Lock className="h-4 w-4" /> : done ? <Check className="h-4 w-4" strokeWidth={3} /> : s.n}
                </span>
                <span className="hidden min-w-0 lg:block">
                  <span className="block text-[11px] font-semibold text-muted">Step {s.n}{done ? " · Complete" : ""}</span>
                  <span className="block truncate text-[13px] font-semibold">{s.label}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mb-4 text-[13px] font-semibold lg:hidden">Step {step}: {STEPS[step - 1].label}</p>

      {locked(step) ? (
        <Card className="text-center">
          <Lock className="mx-auto h-8 w-8 text-muted" />
          <p className="mt-2 font-semibold">{patient ? "Only the doctor can view or edit clinical steps." : "Register the patient in Step 1 first."}</p>
        </Card>
      ) : step === 1 ? (
        <Card>
          <CardHeader icon={UserRound} title="Patient Details" subtitle="Name, Age, Occupation, Marital Status, Phone Number, Address" />
          <Step1Form
            patient={patient}
            onRegistered={(nid) => nav(`/patients/${nid}/case-sheet?step=${role === "doctor" ? 2 : 1}`, { replace: true })}
            onSaved={() => {
              toast("Patient Details saved");
              if (role === "doctor") setStep(2);
              else nav(`/patients/${patient!.id}`);
            }}
          />
        </Card>
      ) : cs ? (
        <>
          {step === 2 && <MedicalStep cs={cs} up={up} gender={patient?.gender} />}
          {step === 3 && <DentalStep cs={cs} up={up} />}
          {step === 4 && <ExamStep cs={cs} up={up} patientId={patient!.id} />}
          {step === 5 && <DiagnosisStep cs={cs} up={up} patientId={patient!.id} />}
          <div className="sticky bottom-24 z-10 mt-4 flex flex-wrap items-center gap-3 rounded-[18px] border border-line bg-card/95 px-4 py-3 backdrop-blur md:bottom-3">
            <span className="flex items-center gap-1.5 text-[12.5px] text-muted"><CloudCheck className="h-4 w-4 text-up" />{savedAt ? `Autosaved ${savedAt}` : "Changes save automatically"}</span>
            {stepValid(step) && <span className="flex items-center gap-1.5 text-[12.5px] font-semibold text-warn"><Info className="h-4 w-4" />{stepValid(step)}</span>}
            <div className="ml-auto flex gap-2">
              <Button variant="secondary" icon={ChevronLeft} onClick={() => setStep((step - 1) as StepN)}>Back</Button>
              <Button onClick={next}>
                {step < 5 ? <>Save & Next <ChevronRight className="h-4 w-4" /></> : <>Finish case sheet <Check className="h-4 w-4" /></>}
              </Button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
function getSessionUser() {
  try {
    return JSON.parse(safeStorage.get("gdc-session-v1") || "{}").user || "Dr. Gowsalya";
  } catch {
    return "Dr. Gowsalya";
  }
}

type Up = (fn: (c: CaseSheet) => void) => void;

/* ---------------- Step 2 ---------------- */
const NOTE_HINTS: Partial<Record<ConditionKey, string>> = {
  diabetes: "Since when, medication, controlled or not (HbA1c)",
  bp: "Hypertension / Hypotension, medication, controlled or not",
  thyroid: "Hypo / Hyper, medication",
  cardiovascular: "On blood thinners? Pacemaker? Stents? Since when?",
  gastrointestinal: "Acid reflux, ulcer, liver disease…",
  respiratory: "Asthma, COPD, TB, inhaler use…",
  others: "Required — this note is always displayed on the dashboard",
};
function MedicalStep({ cs, up, gender }: { cs: CaseSheet; up: Up; gender?: string }) {
  const modules = useDb((d) => d.settings.modules);
  return (
    <div className="grid gap-4 xl:grid-cols-[1.6fr_1fr]">
      <Card>
        <CardHeader icon={HeartPulse} title="Past Medical History" subtitle="Every “Yes” becomes a medical alert badge on every screen" />
        <ul className="divide-y divide-line">
          {CONDITIONS.map(({ key, label }) => {
            const e = cs.medical.conditions[key];
            const othersMissing = key === "others" && e.yes && !e.note.trim();
            return (
              <li key={key} className="py-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[14.5px] font-semibold">{label}</p>
                    {key === "bp" && <p className="text-[12px] text-muted">Hypertension / Hypotension</p>}
                    {key === "cardiovascular" && <p className="text-[12px] text-muted">On blood thinners? Pacemaker?</p>}
                    {key === "others" && <p className="text-[12px] text-muted">Must be noted when selected</p>}
                  </div>
                  <YesNo label={label} value={e.yes} onChange={(v) => up((c) => (c.medical.conditions[key].yes = v))} />
                </div>
                {e.yes && (
                  <div className="mt-3">
                    <Textarea
                      aria-label={`${label} notes`}
                      className={cn("min-h-[64px]", othersMissing && "border-down ring-2 ring-down/20")}
                      value={e.note}
                      onChange={(ev) => up((c) => (c.medical.conditions[key].note = ev.target.value))}
                      placeholder={NOTE_HINTS[key]}
                    />
                    {othersMissing && <p className="mt-1 text-[12px] font-semibold text-down" role="alert">A note is required for “Others”.</p>}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
      <div className="flex flex-col gap-4">
        {modules.drugAllergies && (
          <Card>
            <CardHeader title={<span className="flex items-center gap-2">Drug Allergies <Chip>Recommended</Chip></span>} subtitle="Checked before every prescription" />
            <Input value={cs.medical.allergies} onChange={(e) => up((c) => (c.medical.allergies = e.target.value))} placeholder="e.g. Penicillin, Sulfa" aria-label="Drug allergies" />
            <div className="mt-3"><ChipPicker label="Common allergies" options={["Penicillin", "Sulfa", "NSAIDs / Aspirin", "Lignocaine", "Latex", "Metronidazole"]} value={cs.medical.allergies.split(/,\s*/).filter(Boolean)} onChange={(v) => up((c) => (c.medical.allergies = v.join(", ")))} /></div>
          </Card>
        )}
        {modules.currentMeds && (
          <Card>
            <CardHeader title={<span className="flex items-center gap-2">Current Medications <Chip>Recommended</Chip></span>} />
            <Textarea value={cs.medical.currentMedications} onChange={(e) => up((c) => (c.medical.currentMedications = e.target.value))} placeholder="e.g. Metformin 500 mg BD, Amlodipine 5 mg OD" aria-label="Current medications" />
          </Card>
        )}
        {modules.pregnancy && gender === "Female" && (
          <Card>
            <CardHeader title={<span className="flex items-center gap-2">Pregnancy / Lactation <Chip>Recommended</Chip></span>} />
            <Segmented label="Pregnancy / Lactation" value={cs.medical.pregnancy || "No"} onChange={(v) => up((c) => (c.medical.pregnancy = v))} options={["No", "Pregnant", "Lactating"]} />
          </Card>
        )}
      </div>
    </div>
  );
}

/* ---------------- Step 3 ---------------- */
function DentalStep({ cs, up }: { cs: CaseSheet; up: Up }) {
  const h = cs.dental.hpi;
  const p = cs.dental.past;
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className="xl:col-span-2">
        <CardHeader icon={MessageSquareText} title="Chief Complaint" subtitle="The patient's main problem, in their own words" />
        <Textarea
          value={cs.dental.chiefComplaint}
          onChange={(e) => up((c) => (c.dental.chiefComplaint = e.target.value))}
          placeholder="e.g. Pain in lower right back tooth for 1 week"
          aria-label="Chief Complaint"
          aria-required
          className={cn("text-[15px]", !cs.dental.chiefComplaint.trim() && "border-warn-line")}
        />
        <div className="mt-3"><ChipPicker label="Quick picks" single options={["Pain", "Sensitivity", "Bleeding gums", "Swelling", "Loose tooth", "Broken tooth", "Bad breath", "Check-up", "Cleaning", "Crooked teeth", "Missing tooth", "Discoloured teeth"]} value={[]} onChange={(v) => v[0] && up((c) => (c.dental.chiefComplaint = c.dental.chiefComplaint ? `${c.dental.chiefComplaint}, ${v[0].toLowerCase()}` : v[0]))} /></div>
      </Card>
      <Card>
        <CardHeader title="History of Present Illness" />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Onset"><Segmented label="Onset" value={h.onset || "—"} onChange={(v) => up((c) => (c.dental.hpi.onset = v === "—" ? "" : v))} options={["—", "Sudden", "Gradual"]} /></Field>
          <Field label="Duration"><Input value={h.duration} onChange={(e) => up((c) => (c.dental.hpi.duration = e.target.value))} placeholder="e.g. 1 week" list="durations" /></Field>
        </div>
        <datalist id="durations">{["1 day", "2–3 days", "1 week", "2 weeks", "1 month", "3 months", "6 months", "1 year"].map((d) => <option key={d} value={d} />)}</datalist>
        <div className="mt-4 space-y-4">
          <Field label="Pain type"><ChipPicker label="Pain type" options={["Sharp", "Dull", "Throbbing", "Radiating", "Intermittent", "Continuous", "Night pain"]} value={h.painType} onChange={(v) => up((c) => (c.dental.hpi.painType = v))} /></Field>
          <Field label="Triggers"><ChipPicker label="Triggers" options={["Hot", "Cold", "Sweet", "Biting", "Brushing", "Spontaneous"]} value={h.triggers} onChange={(v) => up((c) => (c.dental.hpi.triggers = v))} /></Field>
          <Field label="Relieving factors"><Input value={h.relieving} onChange={(e) => up((c) => (c.dental.hpi.relieving = e.target.value))} placeholder="e.g. Painkillers, cold water" /></Field>
          <div className="flex items-center justify-between rounded-[12px] bg-subtle px-3 py-2.5"><span className="text-[14px] font-semibold">Swelling</span><Toggle label="Swelling" checked={h.swelling} onChange={(v) => up((c) => (c.dental.hpi.swelling = v))} /></div>
          <Field label="Notes"><Textarea value={h.notes} onChange={(e) => up((c) => (c.dental.hpi.notes = e.target.value))} /></Field>
        </div>
      </Card>
      <Card>
        <CardHeader title="Past Dental History" />
        <div className="space-y-4">
          <Field label="Previous treatment"><ChipPicker label="Previous treatment" options={["Extraction", "Filling", "RCT", "Scaling", "Ortho", "Prosthesis", "Implant", "Surgery"]} value={p.procedures} onChange={(v) => up((c) => (c.dental.past.procedures = v))} /></Field>
          <Field label="Last dental visit"><Select value={p.lastVisit} onChange={(e) => up((c) => (c.dental.past.lastVisit = e.target.value))} placeholder="—" options={["Never", "Less than 6 months ago", "6 months ago", "1 year ago", "2 years ago", "3 years ago", "4 years ago", "5 years ago", "More than 5 years ago", ...(p.lastVisit && !["Never"].includes(p.lastVisit) ? [p.lastVisit] : [])].filter((v, i, a) => a.indexOf(v) === i)} /></Field>
          <Field label="Habits"><ChipPicker label="Habits" options={["Smoking", "Tobacco/pan chewing", "Alcohol", "Bruxism", "Mouth breathing", "Nail biting", "Thumb sucking"]} value={p.habits} onChange={(v) => up((c) => (c.dental.past.habits = v))} /></Field>
          <Field label="Brushing habits"><Input value={p.brushing} onChange={(e) => up((c) => (c.dental.past.brushing = e.target.value))} placeholder="e.g. Twice daily, soft brush" list="brushing" /></Field>
          <datalist id="brushing">{["Once daily", "Twice daily", "Twice daily, soft brush", "Once daily, hard brush", "Uses finger / charcoal"].map((d) => <option key={d} value={d} />)}</datalist>
          <Field label="Notes"><Textarea value={p.notes} onChange={(e) => up((c) => (c.dental.past.notes = e.target.value))} /></Field>
        </div>
      </Card>
    </div>
  );
}

/* ---------------- Step 4 ---------------- */
function ExamStep({ cs, up, patientId }: { cs: CaseSheet; up: Up; patientId: string }) {
  const modules = useDb((d) => d.settings.modules);
  const [notation, setNotation] = useState<"FDI" | "Palmer">("FDI");
  const [sel, setSel] = useState<number | null>(null);
  const ex = cs.exam;
  const findingsAt = sel ? ex.findings[String(sel)] || [] : [];
  const types = FINDING_ORDER.filter((t) => modules.caries || t !== "caries");
  const toggleFinding = (t: FindingType) =>
    up((c) => {
      if (!sel) return;
      const k = String(sel);
      const cur = c.exam.findings[k] || [];
      const has = cur.some((f) => f.type === t);
      let next = has ? cur.filter((f) => f.type !== t) : [...cur, { type: t, detail: FINDINGS[t].details?.[0] }];
      if (!has && t === "missing") next = [{ type: "missing" }];
      if (!has && t !== "missing") next = next.filter((f) => f.type !== "missing");
      if (next.length) c.exam.findings[k] = next;
      else delete c.exam.findings[k];
    });
  const setDetail = (t: FindingType, detail: string) =>
    up((c) => {
      const f = c.exam.findings[String(sel)]?.find((x) => x.type === t);
      if (f) f.detail = detail;
    });
  const auto = teethPresent({ ...ex, teethCountOverride: null });
  const d = dmft(ex);
  const v = ex.vitals;
  const bpHigh = (v.bpSys ?? 0) >= 140 || (v.bpDia ?? 0) >= 90 || ((v.bpSys ?? 999) < 90 && v.bpSys != null);
  const sugarHigh = (v.rbs ?? 0) >= 200 || (v.rbs != null && v.rbs > 0 && v.rbs < 70);
  const setV = (k: keyof ClinicalExam["vitals"], val: string) => up((c) => (c.exam.vitals[k] = val === "" ? null : Number(val)));

  return (
    <div className="grid gap-4">
      <div className="grid gap-4 xl:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader
            icon={ScanFace}
            title="Interactive tooth chart"
            subtitle="Click a tooth, then tag one or more findings"
            action={
              <div className="flex flex-wrap gap-2">
                <Segmented size="sm" label="Dentition" value={ex.dentition} onChange={(v) => up((c) => (c.exam.dentition = v))} options={[{ value: "permanent", label: "Permanent (32)" }, { value: "primary", label: "Primary (20)" }, { value: "mixed", label: "Mixed" }]} />
                <Segmented size="sm" label="Notation" value={notation} onChange={setNotation} options={["FDI", "Palmer"]} />
              </div>
            }
          />
          <ToothChart exam={ex} notation={notation} selected={sel} onSelect={setSel} hideCaries={!modules.caries} />
        </Card>
        <Card>
          {sel ? (
            <>
              <CardHeader title={<>Tooth {toothLabel(sel, notation)} {notation === "Palmer" && <span className="text-muted">({sel})</span>}</>} subtitle={toothName(sel)} action={<Button size="sm" variant="ghost" onClick={() => setSel(null)}>Done</Button>} />
              <div className="flex flex-col gap-2">
                {types.map((t) => {
                  const on = findingsAt.some((f) => f.type === t);
                  const meta = FINDINGS[t];
                  return (
                    <div key={t} className={cn("rounded-[14px] border p-3 transition-colors", on ? "border-primary/40 bg-primary-soft/60" : "border-line")}>
                      <button className="flex w-full items-center gap-3 text-left" onClick={() => toggleFinding(t)} aria-pressed={on}>
                        <LegendSwatch type={t} />
                        <span className="flex-1 text-[14px] font-semibold">{meta.label}{meta.recommended && <span className="ml-1.5 text-[11px] font-medium text-muted">(Recommended)</span>}</span>
                        <span className={cn("grid h-6 w-6 place-items-center rounded-full border", on ? "border-primary bg-primary text-white" : "border-line")}>{on && <Check className="h-3.5 w-3.5" strokeWidth={3} />}</span>
                      </button>
                      {on && meta.details && (
                        <div className="mt-2.5 pl-6">
                          <ChipPicker single label={meta.detailLabel || "Detail"} options={meta.details} value={[findingsAt.find((f) => f.type === t)?.detail || ""]} onChange={(vv) => setDetail(t, vv[0] || meta.details![0])} />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-2 py-10 text-center">
              <ScanFace className="h-10 w-10 text-primary" />
              <p className="text-[15px] font-semibold">Select a tooth on the chart</p>
              <p className="max-w-xs text-[13px] text-muted">Tag Missing, Filled, Fractured, Discolored, Wasting Disease, Mobility, Caries or Ortho. Keyboard: Tab to a tooth and press Enter.</p>
            </div>
          )}
        </Card>
      </div>

      <Card>
        <CardHeader title="Summary" subtitle="Generated automatically from the chart" action={modules.dmft ? <Chip tone="teal">DMFT {d.total} (D{d.D} M{d.M} F{d.F})</Chip> : undefined} />
        <p className="rounded-[12px] bg-subtle px-4 py-3 text-[14px] font-medium leading-relaxed">{examSummary(ex, { caries: modules.caries })}</p>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4 xl:grid-cols-8">
          <div>
            <dt className="text-[12px] font-medium text-muted">Number of Teeth</dt>
            <dd className="mt-1 flex items-center gap-2">
              <Input type="number" className="h-10 w-20 tnum" aria-label="Number of teeth (override)" value={ex.teethCountOverride ?? auto} onChange={(e) => up((c) => (c.exam.teethCountOverride = e.target.value === "" || Number(e.target.value) === auto ? null : Number(e.target.value)))} />
              {ex.teethCountOverride != null && <button className="text-[12px] font-semibold text-primary underline" onClick={() => up((c) => (c.exam.teethCountOverride = null))}>Auto ({auto})</button>}
            </dd>
          </div>
          {(["missing", "filled", "fractured", "discolored", "wasting", "mobility", ...(modules.caries ? ["caries"] : []), "ortho"] as FindingType[]).map((t) => (
            <div key={t}>
              <dt className="flex items-center gap-1.5 text-[12px] font-medium text-muted"><LegendSwatch type={t} />{FINDINGS[t].label.replace("Decayed / ", "")}</dt>
              <dd className="tnum mt-1 text-[14px] font-semibold">{teethWith(ex.findings, t).join(", ") || "—"}</dd>
            </div>
          ))}
        </dl>
      </Card>

      <div className="grid gap-4 xl:grid-cols-2">
        <Card>
          <CardHeader title="Intra Oral Examination" />
          <div className="space-y-4">
            <Field label="Oral hygiene"><Segmented label="Oral hygiene" value={ex.intraOral.oralHygiene || "—"} onChange={(v) => up((c) => (c.exam.intraOral.oralHygiene = v === "—" ? "" : (v as "Good")))} options={["—", "Good", "Fair", "Poor"]} /></Field>
            <Field label="Gingiva"><ChipPicker label="Gingiva" options={["Healthy", "Inflamed", "Bleeding", "Recession", "Hyperplasia"]} value={ex.intraOral.gingiva} onChange={(v) => up((c) => (c.exam.intraOral.gingiva = v))} /></Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Calculus"><Segmented size="sm" label="Calculus" value={ex.intraOral.calculus || "None"} onChange={(v) => up((c) => (c.exam.intraOral.calculus = v))} options={["None", "Mild", "Moderate", "Heavy"]} /></Field>
              <Field label="Stains"><Select value={ex.intraOral.stains} onChange={(e) => up((c) => (c.exam.intraOral.stains = e.target.value))} options={["None", "Tea/coffee", "Tobacco", "Chlorhexidine", "Fluorosis"]} placeholder="—" /></Field>
              <Field label="Soft tissue"><Input value={ex.intraOral.softTissue} onChange={(e) => up((c) => (c.exam.intraOral.softTissue = e.target.value))} placeholder="No abnormality detected" /></Field>
              <Field label="Tongue"><Input value={ex.intraOral.tongue} onChange={(e) => up((c) => (c.exam.intraOral.tongue = e.target.value))} placeholder="Normal / coated / fissured" /></Field>
              <Field label="Palate"><Input value={ex.intraOral.palate} onChange={(e) => up((c) => (c.exam.intraOral.palate = e.target.value))} placeholder="Normal" /></Field>
              <div className="flex items-end"><div className="flex w-full items-center justify-between rounded-[12px] bg-subtle px-3 py-2.5"><span className="text-[14px] font-semibold">Halitosis</span><Toggle label="Halitosis" checked={ex.intraOral.halitosis} onChange={(v) => up((c) => (c.exam.intraOral.halitosis = v))} /></div></div>
            </div>
            <Field label="Notes"><Textarea value={ex.intraOral.notes} onChange={(e) => up((c) => (c.exam.intraOral.notes = e.target.value))} /></Field>
          </div>
        </Card>
        <Card>
          <CardHeader title="Ortho" />
          <div className="space-y-4">
            <Field label="Malocclusion"><Segmented label="Malocclusion" value={ex.ortho.malocclusion || "—"} onChange={(v) => up((c) => (c.exam.ortho.malocclusion = v === "—" ? "" : (v as "Class I")))} options={["—", "Class I", "Class II", "Class III"]} /></Field>
            <div className="grid grid-cols-3 gap-2">
              {(["crowding", "spacing", "crossbite"] as const).map((k) => (
                <label key={k} className="flex items-center justify-between gap-2 rounded-[12px] bg-subtle px-3 py-2.5 text-[13.5px] font-semibold capitalize">
                  {k}
                  <Toggle label={k} checked={ex.ortho[k]} onChange={(v) => up((c) => (c.exam.ortho[k] = v))} />
                </label>
              ))}
            </div>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Overjet"><Input value={ex.ortho.overjet} onChange={(e) => up((c) => (c.exam.ortho.overjet = e.target.value))} placeholder="mm" /></Field>
              <Field label="Overbite"><Input value={ex.ortho.overbite} onChange={(e) => up((c) => (c.exam.ortho.overbite = e.target.value))} placeholder="mm" /></Field>
              <Field label="Midline"><Input value={ex.ortho.midline} onChange={(e) => up((c) => (c.exam.ortho.midline = e.target.value))} placeholder="Coinciding" /></Field>
            </div>
            <Field label="Notes"><Textarea value={ex.ortho.notes} onChange={(e) => up((c) => (c.exam.ortho.notes = e.target.value))} /></Field>
          </div>
        </Card>
      </div>

      <div className="grid gap-4 xl:grid-cols-3">
        {modules.vitals && (
          <Card>
            <CardHeader title={<span className="flex items-center gap-2">Vitals at this visit <Chip>Recommended</Chip></span>} subtitle="Out-of-range values are highlighted before extraction / surgery" />
            <div className="grid grid-cols-2 gap-3">
              <Field label="BP systolic"><Input type="number" className={cn("tnum", bpHigh && "border-down bg-down-bg")} value={v.bpSys ?? ""} onChange={(e) => setV("bpSys", e.target.value)} /></Field>
              <Field label="BP diastolic"><Input type="number" className={cn("tnum", bpHigh && "border-down bg-down-bg")} value={v.bpDia ?? ""} onChange={(e) => setV("bpDia", e.target.value)} /></Field>
              <Field label="Pulse (bpm)"><Input type="number" className="tnum" value={v.pulse ?? ""} onChange={(e) => setV("pulse", e.target.value)} /></Field>
              <Field label="Random Blood Sugar"><Input type="number" className={cn("tnum", sugarHigh && "border-down bg-down-bg")} value={v.rbs ?? ""} onChange={(e) => setV("rbs", e.target.value)} placeholder="mg/dL" /></Field>
              <Field label="HbA1c (%)" className="col-span-2"><Input type="number" step="0.1" className="tnum" value={v.hba1c ?? ""} onChange={(e) => setV("hba1c", e.target.value)} /></Field>
            </div>
            {(bpHigh || sugarHigh) && (
              <p className="mt-3 flex items-start gap-2 rounded-[12px] bg-down-bg px-3 py-2 text-[12.5px] font-semibold text-down" role="alert">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                {bpHigh && "BP is out of range. "}{sugarHigh && "Blood sugar is out of range. "}Re-check before extraction or surgery.
              </p>
            )}
          </Card>
        )}
        {modules.extraOral && (
          <Card>
            <CardHeader title={<span className="flex items-center gap-2">Extra-Oral Examination <Chip>Recommended</Chip></span>} />
            <div className="space-y-3">
              <Field label="Face symmetry"><Input value={ex.extraOral.faceSymmetry} onChange={(e) => up((c) => (c.exam.extraOral.faceSymmetry = e.target.value))} placeholder="Symmetrical" /></Field>
              <Field label="TMJ"><ChipPicker label="TMJ" options={["Normal", "Clicking", "Pain", "Deviation", "Restricted opening"]} value={ex.extraOral.tmj} onChange={(v) => up((c) => (c.exam.extraOral.tmj = v))} /></Field>
              <Field label="Lymph nodes"><Input value={ex.extraOral.lymphNodes} onChange={(e) => up((c) => (c.exam.extraOral.lymphNodes = e.target.value))} placeholder="Not palpable" /></Field>
              <Field label="Lips"><Input value={ex.extraOral.lips} onChange={(e) => up((c) => (c.exam.extraOral.lips = e.target.value))} placeholder="Competent" /></Field>
            </div>
          </Card>
        )}
        <div className="flex flex-col gap-4">
          {modules.perio && (
            <Card>
              <CardHeader title={<span className="flex items-center gap-2">Periodontal notes <Chip>Recommended</Chip></span>} />
              <div className="space-y-3">
                <Field label="Pocket depth"><Input value={ex.perio.pocketDepth} onChange={(e) => up((c) => (c.exam.perio.pocketDepth = e.target.value))} placeholder="e.g. 4–5 mm in 31, 41" /></Field>
                <div className="flex items-center justify-between rounded-[12px] bg-subtle px-3 py-2.5"><span className="text-[14px] font-semibold">Bleeding on probing</span><Toggle label="Bleeding on probing" checked={ex.perio.bop} onChange={(v) => up((c) => (c.exam.perio.bop = v))} /></div>
              </div>
            </Card>
          )}
          {modules.investigations && (
            <Card>
              <CardHeader title={<span className="flex items-center gap-2">Investigations <Chip>Recommended</Chip></span>} subtitle="Advise, then upload results below" />
              <ChipPicker label="Investigations advised" options={["IOPA X-ray", "OPG", "CBCT", "RBS", "CBC", "BT/CT", "HbA1c"]} value={ex.investigations} onChange={(v) => up((c) => (c.exam.investigations = v))} />
            </Card>
          )}
        </div>
      </div>

      <Card>
        <CardHeader title="Photos & X-rays" subtitle="Upload, tag with tooth number and date, compare before / after" />
        <AttachmentsPanel patientId={patientId} />
      </Card>
    </div>
  );
}

/* ---------------- Step 5 ---------------- */
function DiagnosisStep({ cs, up, patientId }: { cs: CaseSheet; up: Up; patientId: string }) {
  const modules = useDb((d) => d.settings.modules);
  const history = useDb((d) =>
    d.caseSheets
      .filter((c) => c.patientId === patientId && c.id !== cs.id)
      .flatMap((c) => c.diagnoses.map((x) => ({ ...x, visit: d.visits.find((v) => v.id === c.visitId)?.visitNo }))),
  );
  const [text, setText] = useState("");
  const [teeth, setTeeth] = useState("");
  const [kind, setKind] = useState<"provisional" | "final">("provisional");
  const suggestedTeeth = useMemo(() => Object.keys(cs.exam.findings).map(Number).sort((a, b) => a - b), [cs.exam.findings]);
  const add = (t = text) => {
    if (!t.trim()) return;
    const ts = teeth.split(/[^0-9]+/).filter(Boolean).map(Number).filter((n) => n >= 11 && n <= 85);
    up((c) => c.diagnoses.push({ id: uid(), date: todayISO(), text: t.trim(), teeth: ts, kind }));
    setText("");
    setTeeth("");
  };
  const list = cs.diagnoses.filter((x) => x.kind === "provisional");
  const finals = cs.diagnoses.filter((x) => x.kind === "final");
  return (
    <div className="grid gap-4 xl:grid-cols-[1.3fr_1fr]">
      <Card>
        <CardHeader icon={Stethoscope} title="Provisional Diagnosis" subtitle="Linked to tooth numbers · stored per visit and never overwritten" />
        {modules.finalDiagnosis && <div className="mb-4"><Segmented label="Diagnosis type" value={kind} onChange={setKind} options={[{ value: "provisional", label: "Provisional Diagnosis" }, { value: "final", label: "Final Diagnosis (after investigations)" }]} /></div>}
        <ChipPicker label="Quick picks" single options={DIAGNOSIS_PICKS} value={[]} onChange={(v) => v[0] && setText(v[0])} />
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px_auto]">
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="Diagnosis (free text or pick above)" aria-label="Diagnosis" onKeyDown={(e) => e.key === "Enter" && add()} />
          <Input value={teeth} onChange={(e) => setTeeth(e.target.value)} placeholder="Teeth e.g. 46, 47" aria-label="Tooth numbers" className="tnum" />
          <Button icon={Plus} onClick={() => add()}>Add</Button>
        </div>
        {suggestedTeeth.length > 0 && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[12px] text-muted">
            Teeth with findings:
            {suggestedTeeth.map((t) => (
              <button key={t} className="rounded-full border border-line px-2 py-0.5 font-semibold text-fg hover:border-primary" onClick={() => setTeeth((s) => (s ? `${s}, ${t}` : String(t)))}>{t}</button>
            ))}
          </div>
        )}
        <ul className="mt-5 divide-y divide-line">
          {[...list, ...finals].map((dx) => (
            <li key={dx.id} className="flex items-center gap-3 py-3">
              <Chip tone={dx.kind === "final" ? "teal" : "neutral"}>{dx.kind === "final" ? "Final" : "Provisional"}</Chip>
              <span className="flex-1 text-[14px] font-semibold">{dx.text}</span>
              {dx.teeth.length > 0 && <span className="tnum text-[13px] text-muted">Teeth {dx.teeth.join(", ")}</span>}
              <span className="text-[12px] text-muted">{fmtDate(dx.date)}</span>
              {dx.date === todayISO() && (
                <button aria-label="Remove diagnosis" onClick={() => up((c) => (c.diagnoses = c.diagnoses.filter((x) => x.id !== dx.id)))} className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-down-bg hover:text-down"><Trash2 className="h-4 w-4" /></button>
              )}
            </li>
          ))}
          {!list.length && !finals.length && <li className="py-6 text-center text-[13px] text-muted">No diagnosis added for this visit yet.</li>}
        </ul>
      </Card>
      <Card>
        <CardHeader title="Chart reference" subtitle={examSummary(cs.exam, { caries: modules.caries })} />
        <ToothChart exam={cs.exam} compact showLegend={false} hideCaries={!modules.caries} highlight={cs.diagnoses.flatMap((d) => d.teeth)} />
        {history.length > 0 && (
          <>
            <h4 className="mt-4 text-[13px] font-semibold">Earlier visits (read-only)</h4>
            <ul className="mt-2 space-y-1.5 text-[13px]">
              {history.map((h) => <li key={h.id} className="flex justify-between gap-2"><span>{h.text}{h.teeth.length ? ` (${h.teeth.join(", ")})` : ""}</span><span className="text-muted">Visit {h.visit} · {fmtDate(h.date)}</span></li>)}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

export { getDb };
