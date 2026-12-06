export type Role = "doctor" | "receptionist";
export type ID = string;

export interface Base {
  id: ID;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  deletedAt?: string | null;
}

export type Gender = "Male" | "Female" | "Other";
export type MaritalStatus = "Single" | "Married" | "Divorced" | "Widowed";

export interface Address {
  door: string;
  area: string;
  city: string;
  district: string;
  state: string;
  pin: string;
}

export interface Patient extends Base {
  opNumber: string; // GDC-YYYY-00001 — generated, never editable
  name: string;
  dob?: string;
  age: number;
  gender: Gender;
  occupation: string;
  maritalStatus: MaritalStatus;
  phone: string;
  address: Address;
  emergencyName?: string;
  emergencyPhone?: string;
  guardianName?: string;
  referredBy?: string;
  registeredAt: string;
  consentToStore: boolean;
}

export interface Visit extends Base {
  patientId: ID;
  visitNo: number;
  date: string; // YYYY-MM-DD
}

export const CONDITIONS = [
  { key: "diabetes", label: "Diabetes" },
  { key: "bp", label: "BP" },
  { key: "thyroid", label: "Thyroid" },
  { key: "cardiovascular", label: "Cardiovascular" },
  { key: "gastrointestinal", label: "Gastrointestinal" },
  { key: "respiratory", label: "Respiratory" },
  { key: "others", label: "Others" },
] as const;
export type ConditionKey = (typeof CONDITIONS)[number]["key"];

export interface ConditionEntry {
  yes: boolean;
  note: string;
}

export interface MedicalHistory {
  conditions: Record<ConditionKey, ConditionEntry>;
  allergies: string;
  currentMedications: string;
  pregnancy: "No" | "Pregnant" | "Lactating" | "";
}

export interface DentalHistory {
  chiefComplaint: string;
  hpi: {
    onset: string;
    duration: string;
    painType: string[];
    triggers: string[];
    relieving: string;
    swelling: boolean;
    notes: string;
  };
  past: {
    procedures: string[];
    lastVisit: string;
    habits: string[];
    brushing: string;
    notes: string;
  };
}

export type FindingType =
  | "missing"
  | "filled"
  | "fractured"
  | "discolored"
  | "wasting"
  | "mobility"
  | "caries"
  | "ortho";

export interface ToothFinding {
  type: FindingType;
  detail?: string; // material / fracture type / intrinsic-extrinsic / wasting type / grade
}

export interface ClinicalExam {
  dentition: "permanent" | "primary" | "mixed";
  findings: Record<string, ToothFinding[]>; // tooth number (FDI) -> findings
  intraOral: {
    softTissue: string;
    gingiva: string[];
    tongue: string;
    palate: string;
    oralHygiene: "Good" | "Fair" | "Poor" | "";
    calculus: string;
    stains: string;
    halitosis: boolean;
    notes: string;
  };
  teethCountOverride?: number | null;
  ortho: {
    malocclusion: "" | "Class I" | "Class II" | "Class III";
    crowding: boolean;
    spacing: boolean;
    overjet: string;
    overbite: string;
    crossbite: boolean;
    midline: string;
    notes: string;
  };
  extraOral: { faceSymmetry: string; tmj: string[]; lymphNodes: string; lips: string };
  perio: { pocketDepth: string; bop: boolean; notes: string };
  vitals: { bpSys?: number | null; bpDia?: number | null; pulse?: number | null; rbs?: number | null; hba1c?: number | null };
  investigations: string[];
}

export interface Diagnosis {
  id: ID;
  date: string;
  text: string;
  teeth: number[];
  kind: "provisional" | "final";
}

export interface CaseSheet extends Base {
  patientId: ID;
  visitId: ID;
  medical: MedicalHistory;
  dental: DentalHistory;
  exam: ClinicalExam;
  diagnoses: Diagnosis[];
  steps: Record<1 | 2 | 3 | 4 | 5, boolean>;
}

export interface Procedure {
  id: ID;
  name: string;
  category: "Diagnostic" | "Preventive" | "Restorative" | "Endodontic" | "Prosthetic" | "Surgical" | "Orthodontic" | "Cosmetic" | "Pedodontic";
  price: number;
  sessions: number;
  multiVisit: boolean;
  consent?: string;
}

export type TreatmentStatus = "Planned" | "In Progress" | "Completed";
export type Phase = "Urgent" | "Phase 1" | "Phase 2" | "Optional";

export interface TreatmentSession {
  id: ID;
  date: string;
  done: string;
  la: string;
  materials: string;
  notes: string;
  nextStep: string;
}

export interface TreatmentItem {
  id: ID;
  tooth: number | null;
  procedureId: ID;
  phase: Phase;
  sessions: number;
  notes: string;
  status: TreatmentStatus;
  log: TreatmentSession[];
}

export interface TreatmentPlan extends Base {
  patientId: ID;
  label: string; // Plan A / Plan B
  selected: boolean;
  items: TreatmentItem[];
}

export type DiscountType = "amount" | "percent";
export interface EstimateItem {
  id: ID;
  procedure: string;
  tooth: number | null;
  qty: number;
  unitPrice: number;
  discType: DiscountType;
  discValue: number;
}

export type EstimateStatus = "Draft" | "Shared" | "Accepted" | "Declined";
export interface Estimate extends Base {
  number: string;
  patientId: ID;
  planId: ID | null;
  date: string;
  validUntil: string;
  status: EstimateStatus;
  items: EstimateItem[];
  overallDiscType: DiscountType;
  overallDiscValue: number;
  taxPct: number;
  instalments: { id: ID; date: string; amount: number; note: string }[];
  invoiceId?: ID | null;
}

export type MedCategory = "Antibiotic" | "Analgesic" | "Anti-inflammatory" | "Antiseptic" | "Mouthwash" | "Gel" | "Antacid";
export interface Medicine {
  id: ID;
  name: string;
  generic: string;
  category: MedCategory;
  strength: string;
  form: "Tablet" | "Capsule" | "Mouthwash" | "Gel" | "Syrup";
  defaultDosage: string;
  defaultTiming: "After Food" | "Before Food" | "—";
  defaultDays: number;
  price: number;
  stock: number | null;
  allergyTags: string[];
}

export interface RxItem {
  id: ID;
  medicineId: ID;
  name: string;
  strength: string;
  form: string;
  dosage: string; // 1-0-1 / SOS
  timing: string;
  days: number;
  qty: number;
  instructions: string;
}

export interface Prescription extends Base {
  patientId: ID;
  date: string;
  diagnosis: string;
  items: RxItem[];
  advice: string;
  reviewDate: string;
  bilingual: boolean;
}

export interface RxTemplate {
  id: ID;
  name: string;
  items: { medicineId: ID; dosage: string; timing: string; days: number; instructions: string }[];
  advice: string;
}

export type ApptStatus = "Scheduled" | "Confirmed" | "Checked-in" | "In Chair" | "Completed" | "No-show" | "Cancelled" | "Rescheduled";
export interface Appointment extends Base {
  patientId: ID;
  date: string;
  time: string; // HH:mm
  duration: number;
  purpose: string;
  treatmentItemId?: ID | null;
  notes: string;
  status: ApptStatus;
  token?: number | null;
  walkIn: boolean;
}

export type PayMode = "Cash" | "UPI" | "Card" | "Bank Transfer";
export interface Payment {
  id: ID;
  date: string;
  amount: number;
  mode: PayMode;
  ref: string;
  receiptNo: string;
}

export interface InvoiceItem {
  id: ID;
  description: string;
  tooth: number | null;
  qty: number;
  unitPrice: number;
  discount: number; // amount
  treatmentItemId?: ID | null;
}

export type InvoiceStatus = "Unpaid" | "Partially Paid" | "Paid" | "Cancelled";
export interface Invoice extends Base {
  number: string;
  patientId: ID;
  date: string;
  items: InvoiceItem[];
  discount: number;
  taxPct: number;
  payments: Payment[];
  cancelled: boolean;
  cancelReason?: string;
  estimateId?: ID | null;
  notes: string;
}

export type LabStatus = "Sent" | "Received" | "Fitted";
export interface LabOrder extends Base {
  patientId: ID;
  workType: string;
  tooth: string;
  shade: string;
  lab: string;
  sentDate: string;
  dueDate: string;
  status: LabStatus;
  charge: number;
}

export interface Recall extends Base {
  patientId: ID;
  dueDate: string;
  reason: string;
  status: "Due" | "Contacted" | "Booked" | "Done";
}

export interface ConsentTemplate {
  id: ID;
  name: string;
  body: string;
}

export interface Consent extends Base {
  patientId: ID;
  templateId: ID;
  title: string;
  body: string;
  signedAt: string;
  signature: string; // data URL
  witness: string;
}

export interface Attachment extends Base {
  patientId: ID;
  name: string;
  kind: "IOPA" | "OPG" | "CBCT" | "Photo" | "Lab report" | "Other";
  tooth: number | null;
  date: string;
  tag: "Before" | "After" | "";
  dataUrl: string;
}

export interface AuditLog {
  id: ID;
  at: string;
  user: string;
  role: Role;
  action: "create" | "update" | "delete" | "cancel" | "print";
  entity: string;
  detail: string;
  patientId?: ID;
}

export const MODULES = [
  { key: "emergencyContact", label: "Alternate / Emergency Contact", group: "Patient Details" },
  { key: "referredBy", label: "Referred By", group: "Patient Details" },
  { key: "drugAllergies", label: "Drug Allergies", group: "Past Medical History" },
  { key: "currentMeds", label: "Current Medications", group: "Past Medical History" },
  { key: "pregnancy", label: "Pregnancy / Lactation", group: "Past Medical History" },
  { key: "caries", label: "Decayed / Caries tagging", group: "Clinical Examination" },
  { key: "dmft", label: "DMFT score", group: "Clinical Examination" },
  { key: "extraOral", label: "Extra-Oral Examination", group: "Clinical Examination" },
  { key: "perio", label: "Periodontal notes", group: "Clinical Examination" },
  { key: "vitals", label: "Vitals at this visit", group: "Clinical Examination" },
  { key: "investigations", label: "Investigations", group: "Clinical Examination" },
  { key: "finalDiagnosis", label: "Final Diagnosis", group: "Provisional Diagnosis" },
  { key: "sessionNotes", label: "Treatment Done notes per session", group: "Treatment Plan" },
  { key: "consent", label: "Procedure consent", group: "Treatment Plan" },
  { key: "recalls", label: "Recalls", group: "Appointment Booking" },
  { key: "labWork", label: "Lab Work tracking", group: "Clinic" },
  { key: "viewer3d", label: "3D Tooth Viewer", group: "Clinic" },
] as const;
export type ModuleKey = (typeof MODULES)[number]["key"];

export interface Settings {
  clinic: { name: string; tagline: string; address: string; phone: string; email: string; gstin: string; upiId: string };
  doctor: { name: string; qualification: string; regNo: string; signature: string };
  opPrefix: string;
  invPrefix: string;
  estPrefix: string;
  hours: { start: string; end: string; lunchStart: string; lunchEnd: string };
  sundayOff: boolean;
  holidays: { date: string; name: string }[];
  taxPct: number;
  modules: Record<ModuleKey, boolean>;
  integrations: Record<string, { enabled: boolean; config: Record<string, string> }>;
  sessionTimeoutMin: number;
}

export interface Counters {
  op: Record<string, number>;
  inv: Record<string, number>;
  est: Record<string, number>;
  rcpt: Record<string, number>;
}

export interface DB {
  version: number;
  patients: Patient[];
  visits: Visit[];
  caseSheets: CaseSheet[];
  procedures: Procedure[];
  plans: TreatmentPlan[];
  estimates: Estimate[];
  medicines: Medicine[];
  prescriptions: Prescription[];
  rxTemplates: RxTemplate[];
  appointments: Appointment[];
  invoices: Invoice[];
  labOrders: LabOrder[];
  recalls: Recall[];
  consentTemplates: ConsentTemplate[];
  consents: Consent[];
  attachments: Attachment[];
  audit: AuditLog[];
  settings: Settings;
  counters: Counters;
}
