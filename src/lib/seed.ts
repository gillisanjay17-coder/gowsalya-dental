import type {
  Appointment, ApptStatus, CaseSheet, ClinicalExam, ConditionKey, ConsentTemplate, DB, Estimate, EstimateStatus, FindingType,
  Invoice, LabOrder, MedicalHistory, Medicine, Patient, Phase, Prescription, Procedure, Recall, RxTemplate, Settings,
  TreatmentPlan, TreatmentStatus, Visit, Gender, MaritalStatus, PayMode,
} from "./types";
import { MODULES } from "./types";
import { addDays, todayISO, uid } from "./utils";

const DOCTOR = "Dr. Gowsalya";
const ts = (iso: string, hm = "10:00") => new Date(`${iso}T${hm}:00+05:30`).toISOString();
const base = (iso: string, by = DOCTOR) => ({ id: uid(), createdAt: ts(iso), updatedAt: ts(iso), createdBy: by, deletedAt: null });

export function defaultSettings(): Settings {
  return {
    clinic: {
      name: "Gowsalya Dental Care",
      tagline: "Multi-speciality Dental Clinic",
      address: "Clinic address, Area, City, Tamil Nadu – 600001",
      phone: "+91 90000 00000",
      email: "clinic@example.com",
      gstin: "",
      upiId: "gowsalyadental@upi",
    },
    doctor: { name: DOCTOR, qualification: "B.D.S.", regNo: "TNDC Reg. No. —", signature: "" },
    opPrefix: "GDC",
    invPrefix: "INV",
    estPrefix: "EST",
    hours: { start: "10:00", end: "20:30", lunchStart: "13:30", lunchEnd: "16:30" },
    sundayOff: true,
    holidays: [
      { date: `${todayISO().slice(0, 4)}-12-25`, name: "Christmas" },
      { date: `${Number(todayISO().slice(0, 4)) + 1}-01-15`, name: "Pongal" },
      { date: `${Number(todayISO().slice(0, 4)) + 1}-01-16`, name: "Thiruvalluvar Day" },
    ],
    taxPct: 0,
    modules: Object.fromEntries(MODULES.map((m) => [m.key, true])) as Settings["modules"],
    integrations: {
      whatsapp: { enabled: true, config: { businessNumber: "", template: "Hi {name}, your appointment at Gowsalya Dental Care is on {date} at {time}." } },
      sms: { enabled: false, config: { provider: "", senderId: "" } },
      razorpay: { enabled: false, config: { keyId: "" } },
      gcal: { enabled: false, config: { calendarId: "" } },
      reviews: { enabled: false, config: { reviewLink: "" } },
      backup: { enabled: true, config: { schedule: "Daily 11:00 PM" } },
    },
    sessionTimeoutMin: 30,
  };
}

export const PROCEDURES: Procedure[] = (
  [
    ["Consultation", "Diagnostic", 300, 1],
    ["IOPA X-ray", "Diagnostic", 250, 1],
    ["OPG", "Diagnostic", 600, 1],
    ["Scaling & Polishing", "Preventive", 1200, 1],
    ["Composite Filling", "Restorative", 1500, 1],
    ["GIC Filling", "Restorative", 900, 1],
    ["RCT", "Endodontic", 5500, 3, "RCT"],
    ["Re-RCT", "Endodontic", 7500, 3, "RCT"],
    ["Post & Core", "Restorative", 2500, 1],
    ["Crown — Metal", "Prosthetic", 3000, 2],
    ["Crown — PFM", "Prosthetic", 5500, 2],
    ["Crown — Zirconia", "Prosthetic", 12000, 2],
    ["Crown — E-max", "Prosthetic", 15000, 2],
    ["Extraction", "Surgical", 800, 1, "Extraction"],
    ["Surgical / Impaction Extraction", "Surgical", 4500, 1, "Surgery"],
    ["Implant", "Surgical", 35000, 3, "Implant"],
    ["Bridge (per unit)", "Prosthetic", 6000, 2],
    ["Complete Denture", "Prosthetic", 18000, 4],
    ["Partial Denture", "Prosthetic", 6000, 3],
    ["Braces", "Orthodontic", 45000, 18],
    ["Aligners", "Orthodontic", 120000, 12],
    ["Teeth Whitening", "Cosmetic", 8000, 1],
    ["Pulpectomy", "Pedodontic", 3000, 2],
    ["Pit & Fissure Sealant", "Preventive", 800, 1],
    ["Fluoride Application", "Preventive", 700, 1],
  ] as [string, Procedure["category"], number, number, string?][]
).map(([name, category, price, sessions, consent], i) => ({
  id: `proc_${i + 1}`,
  name,
  category,
  price,
  sessions,
  multiVisit: sessions > 1,
  consent,
}));
const P = (name: string) => PROCEDURES.find((p) => p.name === name)!;

export const MEDICINES: Medicine[] = (
  [
    ["Mox 500", "Amoxicillin", "Antibiotic", "500 mg", "Capsule", "1-1-1", "After Food", 5, 85, 120, ["penicillin", "amoxicillin"]],
    ["Augmentin 625 Duo", "Amoxicillin + Clavulanic acid", "Antibiotic", "625 mg", "Tablet", "1-0-1", "After Food", 5, 210, 80, ["penicillin", "amoxicillin"]],
    ["Metrogyl 400", "Metronidazole", "Antibiotic", "400 mg", "Tablet", "1-1-1", "After Food", 5, 30, 150, ["metronidazole"]],
    ["Azithral 500", "Azithromycin", "Antibiotic", "500 mg", "Tablet", "1-0-0", "Before Food", 3, 120, 60, ["macrolide", "azithromycin"]],
    ["Dalacin C 300", "Clindamycin", "Antibiotic", "300 mg", "Capsule", "1-1-1", "After Food", 5, 260, 40, ["clindamycin"]],
    ["Brufen 400", "Ibuprofen", "Analgesic", "400 mg", "Tablet", "1-0-1", "After Food", 3, 25, 200, ["nsaid", "ibuprofen"]],
    ["Dolo 650", "Paracetamol", "Analgesic", "650 mg", "Tablet", "1-1-1", "After Food", 3, 30, 300, ["paracetamol"]],
    ["Zerodol-P", "Aceclofenac + Paracetamol", "Analgesic", "100/325 mg", "Tablet", "1-0-1", "After Food", 3, 60, 180, ["nsaid", "aceclofenac"]],
    ["Ketorol DT", "Ketorolac", "Analgesic", "10 mg", "Tablet", "SOS", "After Food", 2, 45, 90, ["nsaid", "ketorolac"]],
    ["Voveran 50", "Diclofenac", "Analgesic", "50 mg", "Tablet", "1-0-1", "After Food", 3, 28, 140, ["nsaid", "diclofenac"]],
    ["Serratiflam", "Serratiopeptidase", "Anti-inflammatory", "10 mg", "Tablet", "1-0-1", "After Food", 5, 95, 70, ["serratiopeptidase"]],
    ["Chymoral Forte", "Trypsin + Chymotrypsin", "Anti-inflammatory", "100000 AU", "Tablet", "1-1-1", "Before Food", 5, 150, 60, ["chymotrypsin"]],
    ["Pan 40", "Pantoprazole", "Antacid", "40 mg", "Tablet", "1-0-0", "Before Food", 5, 110, 160, ["pantoprazole"]],
    ["Rablet 20", "Rabeprazole", "Antacid", "20 mg", "Tablet", "1-0-0", "Before Food", 5, 90, 100, ["rabeprazole"]],
    ["Hexidine", "Chlorhexidine 0.2%", "Mouthwash", "0.2% w/v", "Mouthwash", "1-0-1", "After Food", 10, 120, 45, ["chlorhexidine"]],
    ["Betadine Gargle", "Povidone-iodine 2%", "Antiseptic", "2% w/v", "Mouthwash", "1-1-1", "After Food", 5, 140, 30, ["iodine", "povidone"]],
    ["Metrohex Gel", "Metronidazole + Chlorhexidine", "Gel", "1% + 0.25%", "Gel", "1-0-1", "After Food", 7, 95, 35, ["metronidazole", "chlorhexidine"]],
    ["Dologel CT", "Choline salicylate + Lignocaine", "Gel", "8.7% + 2%", "Gel", "SOS", "—", 5, 105, 40, ["salicylate", "lignocaine"]],
    ["Mucopain Gel", "Benzocaine", "Gel", "20% w/w", "Gel", "SOS", "—", 5, 85, 25, ["benzocaine"]],
    ["Septran DS", "Sulfamethoxazole + Trimethoprim", "Antibiotic", "800/160 mg", "Tablet", "1-0-1", "After Food", 5, 35, 50, ["sulfa", "sulfonamide"]],
  ] as [string, string, Medicine["category"], string, Medicine["form"], string, Medicine["defaultTiming"], number, number, number, string[]][]
).map(([name, generic, category, strength, form, dosage, timing, days, price, stock, tags], i) => ({
  id: `med_${i + 1}`,
  name,
  generic,
  category,
  strength,
  form,
  defaultDosage: dosage,
  defaultTiming: timing,
  defaultDays: days,
  price,
  stock,
  allergyTags: tags,
}));
const M = (name: string) => MEDICINES.find((m) => m.name === name)!;

export const RX_TEMPLATES: RxTemplate[] = [
  {
    id: "rxt_1",
    name: "Post-Extraction",
    items: [
      { medicineId: M("Augmentin 625 Duo").id, dosage: "1-0-1", timing: "After Food", days: 5, instructions: "Complete the course" },
      { medicineId: M("Zerodol-P").id, dosage: "1-0-1", timing: "After Food", days: 3, instructions: "For pain" },
      { medicineId: M("Pan 40").id, dosage: "1-0-0", timing: "Before Food", days: 5, instructions: "Empty stomach" },
    ],
    advice: "Bite on the gauze for 45 minutes. No spitting or rinsing for 24 hours. Cold, soft food today. Avoid smoking and straws. Warm saline rinses from tomorrow.",
  },
  {
    id: "rxt_2",
    name: "Post-RCT",
    items: [
      { medicineId: M("Brufen 400").id, dosage: "1-0-1", timing: "After Food", days: 3, instructions: "For pain" },
      { medicineId: M("Pan 40").id, dosage: "1-0-0", timing: "Before Food", days: 3, instructions: "" },
    ],
    advice: "Avoid chewing hard food on the treated side until the crown is placed. Mild tenderness for 2–3 days is normal.",
  },
  {
    id: "rxt_3",
    name: "Pain & Swelling",
    items: [
      { medicineId: M("Mox 500").id, dosage: "1-1-1", timing: "After Food", days: 5, instructions: "" },
      { medicineId: M("Metrogyl 400").id, dosage: "1-1-1", timing: "After Food", days: 5, instructions: "Avoid alcohol" },
      { medicineId: M("Serratiflam").id, dosage: "1-0-1", timing: "After Food", days: 5, instructions: "" },
      { medicineId: M("Dolo 650").id, dosage: "SOS", timing: "After Food", days: 3, instructions: "Only if pain" },
    ],
    advice: "Warm saline gargle 4 times a day. Report if swelling increases or fever develops.",
  },
  {
    id: "rxt_4",
    name: "Gum Infection",
    items: [
      { medicineId: M("Metrogyl 400").id, dosage: "1-1-1", timing: "After Food", days: 5, instructions: "Avoid alcohol" },
      { medicineId: M("Hexidine").id, dosage: "1-0-1", timing: "After Food", days: 10, instructions: "10 ml, rinse 1 minute, do not dilute" },
      { medicineId: M("Metrohex Gel").id, dosage: "1-0-1", timing: "After Food", days: 7, instructions: "Massage on gums" },
    ],
    advice: "Brush twice daily with a soft brush. Use dental floss once a day. Avoid tobacco.",
  },
];

export const CONSENT_TEMPLATES: ConsentTemplate[] = [
  {
    id: "ct_ext",
    name: "Extraction",
    body: "I consent to the extraction of the tooth/teeth listed. The doctor has explained the procedure, the alternatives, and the possible risks including pain, swelling, bleeding, dry socket, infection, numbness of lip or tongue, and damage to adjacent teeth. I have disclosed my full medical history and current medicines.",
  },
  {
    id: "ct_rct",
    name: "RCT",
    body: "I consent to root canal treatment of the tooth listed. I understand that it requires multiple visits, that a crown is usually advised afterwards, and that risks include instrument separation, perforation, post-operative pain, and that the treatment may occasionally fail and need re-treatment or extraction.",
  },
  {
    id: "ct_imp",
    name: "Implant",
    body: "I consent to dental implant placement. The doctor has explained the surgical stages, healing time, costs, and risks including failure of integration, infection, nerve injury, sinus involvement and the need for bone grafting. Smoking and uncontrolled diabetes reduce success.",
  },
  {
    id: "ct_srg",
    name: "Surgery",
    body: "I consent to the oral surgical procedure described. I understand the risks including swelling, bleeding, infection, nerve injury and the possible need for further treatment, and I agree to follow the post-operative instructions.",
  },
];

type PlanLine = [string, number | null, Phase, TreatmentStatus];
interface Spec {
  name: string;
  age: number;
  gender: Gender;
  occ: string;
  marital: MaritalStatus;
  phone: string;
  door: string;
  area: string;
  city: string;
  district: string;
  pin: string;
  ref: string;
  reg: number; // days ago
  med: Partial<Record<ConditionKey, string>>;
  allergies?: string;
  curMeds?: string;
  preg?: MedicalHistory["pregnancy"];
  cc: string;
  hpi: [string, string, string[], string[], string, boolean];
  past: [string[], string, string[], string];
  f: [number, FindingType, string?][];
  io: [ClinicalExam["intraOral"]["oralHygiene"], string[], string, string];
  ortho?: Partial<ClinicalExam["ortho"]>;
  dentition?: ClinicalExam["dentition"];
  vit: [number, number, number, number?, number?];
  dx: [string, number[]][];
  plan: PlanLine[];
  planB?: PlanLine[];
  est: EstimateStatus | null;
  rx: string | null;
  paid: number | null; // fraction of bill paid
  steps?: number;
}

const SPECS: Spec[] = [
  {
    name: "Murugan S", age: 58, gender: "Male", occ: "Farmer", marital: "Married", phone: "9842011223", door: "14, Kamaraj Street", area: "Perur", city: "Coimbatore", district: "Coimbatore", pin: "641010", ref: "Friend", reg: 240,
    med: { bp: "Hypertension since 2015, on Amlodipine 5 mg — controlled", cardiovascular: "On Aspirin 75 mg (blood thinner)", others: "Underwent angioplasty in 2022 — consult cardiologist before surgery" },
    cc: "Loose teeth in the lower front region", hpi: ["Gradual", "6 months", ["Dull"], ["Biting"], "None", false],
    past: [["Extraction"], "2 years ago", ["Tobacco/pan chewing"], "Once daily, hard brush"],
    f: [[31, "mobility", "Grade II"], [41, "mobility", "Grade II"], [38, "missing"], [48, "missing"], [17, "filled", "Amalgam"]], io: ["Poor", ["Inflamed", "Recession"], "Heavy", "Tobacco"],
    vit: [148, 92, 82, 132], dx: [["Chronic Periodontitis", [31, 41]], ["Partially Edentulous", [38, 48]]],
    plan: [["Scaling & Polishing", null, "Urgent", "Completed"], ["Extraction", 31, "Phase 1", "Planned"], ["Partial Denture", null, "Phase 2", "Planned"]],
    est: "Shared", rx: "Gum Infection", paid: 1,
  },
  {
    name: "Priya Venkatesh", age: 29, gender: "Female", occ: "Software Engineer", marital: "Single", phone: "9789045671", door: "Flat 3B, Lotus Apartments", area: "Saravanampatti", city: "Coimbatore", district: "Coimbatore", pin: "641035", ref: "Google", reg: 180,
    med: {}, allergies: "Penicillin (rash)", cc: "Food lodgement and sensitivity in upper left back tooth",
    hpi: ["Sudden", "2 weeks", ["Sharp"], ["Cold", "Sweet"], "Avoiding cold drinks", false], past: [["Scaling"], "1 year ago", [], "Twice daily, soft brush"],
    f: [[26, "caries"], [27, "caries"], [16, "filled", "Composite"]], io: ["Good", ["Healthy"], "Mild", "None"],
    vit: [112, 74, 76, 96], dx: [["Dental Caries", [26, 27]], ["Reversible Pulpitis", [26]]],
    plan: [["Composite Filling", 26, "Urgent", "Completed"], ["Composite Filling", 27, "Phase 1", "Completed"]],
    est: "Accepted", rx: null, paid: 1,
  },
  {
    name: "Karthik Rajan", age: 34, gender: "Male", occ: "Auto Driver", marital: "Married", phone: "9443322110", door: "7/22, Bharathi Nagar", area: "Gandhipuram", city: "Coimbatore", district: "Coimbatore", pin: "641012", ref: "Walk-in", reg: 30,
    med: { respiratory: "Asthma — uses Salbutamol inhaler SOS" }, curMeds: "Salbutamol inhaler SOS",
    cc: "Severe throbbing pain in lower right back tooth at night", hpi: ["Sudden", "4 days", ["Throbbing"], ["Hot", "Biting"], "Painkillers give relief for 2–3 hours", true],
    past: [[], "Never", ["Smoking"], "Once daily"], f: [[46, "caries"], [47, "fractured", "Dentin"], [36, "discolored", "Extrinsic"]], io: ["Fair", ["Bleeding"], "Moderate", "Tobacco"],
    vit: [126, 84, 88, 108], dx: [["Irreversible Pulpitis", [46]], ["Fractured Tooth", [47]]],
    plan: [["RCT", 46, "Urgent", "In Progress"], ["Crown — PFM", 46, "Phase 1", "Planned"], ["Composite Filling", 47, "Phase 1", "Planned"]],
    planB: [["Extraction", 46, "Urgent", "Planned"], ["Implant", 46, "Phase 2", "Planned"], ["Composite Filling", 47, "Phase 1", "Planned"]],
    est: "Accepted", rx: "Pain & Swelling", paid: 0.5,
  },
  {
    name: "Meenakshi Sundaram", age: 67, gender: "Female", occ: "Retired Teacher", marital: "Widowed", phone: "9944556677", door: "3, Temple Car Street", area: "Town Hall", city: "Madurai", district: "Madurai", pin: "625001", ref: "Doctor referral", reg: 300,
    med: { diabetes: "Type 2 for 12 years, on Metformin 500 mg BD — HbA1c 7.9%", thyroid: "Hypothyroid, on Thyronorm 50 mcg" },
    cc: "Difficulty chewing — wants new dentures", hpi: ["Gradual", "1 year", [], ["Biting"], "", false], past: [["Extraction", "Prosthesis"], "3 years ago", [], "Denture cleaning daily"],
    f: [[17, "missing"], [16, "missing"], [15, "missing"], [26, "missing"], [27, "missing"], [36, "missing"], [37, "missing"], [46, "missing"], [47, "missing"], [13, "wasting", "Attrition"], [23, "wasting", "Attrition"]],
    io: ["Fair", ["Recession"], "Mild", "None"], vit: [134, 82, 78, 186, 7.9], dx: [["Partially Edentulous", [16, 26, 36, 46]], ["Attrition", [13, 23]]],
    plan: [["Partial Denture", null, "Phase 1", "In Progress"]], est: "Accepted", rx: null, paid: 0.3,
  },
  {
    name: "Arjun Kumar", age: 12, gender: "Male", occ: "Student", marital: "Single", phone: "9600112233", door: "21, Nehru Street", area: "RS Puram", city: "Coimbatore", district: "Coimbatore", pin: "641002", ref: "Friend", reg: 90,
    med: {}, cc: "Forwardly placed upper front teeth", hpi: ["Gradual", "2 years", [], [], "", false], past: [[], "Never", ["Mouth breathing"], "Twice daily"],
    f: [[11, "ortho", "Malposed"], [21, "ortho", "Malposed"], [84, "caries"], [85, "filled", "GIC"]], dentition: "mixed",
    io: ["Fair", ["Inflamed"], "Mild", "None"], ortho: { malocclusion: "Class II", overjet: "7 mm", overbite: "4 mm", spacing: true, midline: "Coinciding" },
    vit: [104, 66, 84], dx: [["Malocclusion", [11, 21]], ["Dental Caries", [84]]],
    plan: [["Pulpectomy", 84, "Urgent", "Planned"], ["Braces", null, "Phase 2", "Planned"]], est: "Draft", rx: null, paid: null,
  },
  {
    name: "Divya Bharathi", age: 26, gender: "Female", occ: "Staff Nurse", marital: "Married", phone: "9361234509", door: "5, Kumaran Nagar", area: "Peelamedu", city: "Coimbatore", district: "Coimbatore", pin: "641004", ref: "Google", reg: 14,
    med: {}, preg: "Pregnant", allergies: "", cc: "Bleeding gums while brushing", hpi: ["Gradual", "1 month", [], ["Brushing"], "", false], past: [["Scaling"], "2 years ago", [], "Twice daily"],
    f: [], io: ["Fair", ["Bleeding", "Inflamed"], "Moderate", "None"], vit: [108, 70, 90, 92], dx: [["Chronic Gingivitis", []]],
    plan: [["Scaling & Polishing", null, "Phase 1", "Planned"]], est: null, rx: null, paid: null, steps: 5,
  },
  {
    name: "Senthil Nathan", age: 41, gender: "Male", occ: "Textile Business", marital: "Married", phone: "9787654321", door: "88, Avinashi Road", area: "Kumar Nagar", city: "Tiruppur", district: "Tiruppur", pin: "641603", ref: "Patient referral", reg: 120,
    med: { gastrointestinal: "Acid reflux (GERD), on Pantoprazole occasionally" },
    cc: "Broken upper front tooth after a fall", hpi: ["Sudden", "3 days", ["Sharp"], ["Cold"], "", false], past: [["Filling"], "5 years ago", ["Alcohol"], "Twice daily"],
    f: [[11, "fractured", "Pulp involved"], [21, "discolored", "Intrinsic"], [36, "filled", "Amalgam"]], io: ["Good", ["Healthy"], "Mild", "Tea/coffee"],
    vit: [122, 80, 72, 112], dx: [["Fractured Tooth", [11]], ["Irreversible Pulpitis", [11]]],
    plan: [["RCT", 11, "Urgent", "Completed"], ["Post & Core", 11, "Phase 1", "Completed"], ["Crown — Zirconia", 11, "Phase 1", "In Progress"]],
    est: "Accepted", rx: "Post-RCT", paid: 0.6,
  },
  {
    name: "Kavitha Ganesan", age: 38, gender: "Female", occ: "Homemaker", marital: "Married", phone: "9500987654", door: "12, Gandhi Road", area: "Fairlands", city: "Salem", district: "Salem", pin: "636016", ref: "Friend", reg: 60,
    med: { thyroid: "Hypothyroid, on Eltroxin 75 mcg", others: "Migraine — on Propranolol 20 mg" },
    cc: "Pain in upper right back tooth while chewing", hpi: ["Gradual", "3 weeks", ["Dull"], ["Biting", "Sweet"], "", false], past: [["Filling", "RCT"], "1 year ago", ["Bruxism"], "Twice daily"],
    f: [[16, "caries"], [14, "filled", "Composite"], [24, "wasting", "Abrasion"], [25, "wasting", "Abrasion"]], io: ["Good", ["Healthy"], "Mild", "None"],
    vit: [118, 76, 74, 102], dx: [["Dental Caries", [16]], ["Dentin Hypersensitivity", [24, 25]]],
    plan: [["Composite Filling", 16, "Phase 1", "Planned"], ["GIC Filling", 24, "Phase 1", "Planned"], ["GIC Filling", 25, "Phase 1", "Planned"]], est: "Shared", rx: null, paid: null,
  },
  {
    name: "Ramesh Babu", age: 52, gender: "Male", occ: "Bank Manager", marital: "Married", phone: "9842567890", door: "45, Race Course Road", area: "Race Course", city: "Coimbatore", district: "Coimbatore", pin: "641018", ref: "Doctor referral", reg: 200,
    med: { diabetes: "Type 2 since 2018, on Glycomet GP1 — poorly controlled", bp: "Hypertension, on Telmisartan 40 mg" },
    cc: "Missing lower left back tooth — wants a fixed replacement", hpi: ["", "1 year since extraction", [], [], "", false], past: [["Extraction", "RCT"], "1 year ago", ["Smoking"], "Twice daily"],
    f: [[36, "missing"], [46, "filled", "Composite"], [37, "mobility", "Grade I"]], io: ["Fair", ["Recession"], "Moderate", "Tobacco"],
    vit: [152, 96, 80, 214, 8.6], dx: [["Partially Edentulous", [36]], ["Chronic Periodontitis", [37]]],
    plan: [["OPG", null, "Urgent", "Completed"], ["Implant", 36, "Phase 2", "Planned"]], planB: [["Bridge (per unit)", 35, "Phase 1", "Planned"], ["Bridge (per unit)", 36, "Phase 1", "Planned"], ["Bridge (per unit)", 37, "Phase 1", "Planned"]],
    est: "Shared", rx: null, paid: 1,
  },
  {
    name: "Anitha Joseph", age: 31, gender: "Female", occ: "Pharmacist", marital: "Married", phone: "9443098765", door: "9, Church Street", area: "Ukkadam", city: "Coimbatore", district: "Coimbatore", pin: "641001", ref: "Google", reg: 45,
    med: {}, allergies: "Sulfa drugs", cc: "Wants whiter teeth before her sister's wedding", hpi: ["", "", [], [], "", false], past: [["Scaling"], "6 months ago", [], "Twice daily"],
    f: [[11, "discolored", "Extrinsic"], [21, "discolored", "Extrinsic"], [12, "discolored", "Extrinsic"]], io: ["Good", ["Healthy"], "None", "Tea/coffee"],
    vit: [110, 72, 70], dx: [["Extrinsic stains", [11, 12, 21]]],
    plan: [["Scaling & Polishing", null, "Phase 1", "Completed"], ["Teeth Whitening", null, "Optional", "Planned"]], est: "Accepted", rx: null, paid: 0.4,
  },
  {
    name: "Vignesh Raja", age: 23, gender: "Male", occ: "College Student", marital: "Single", phone: "8925012345", door: "Room 12, Men's Hostel", area: "Sulur", city: "Coimbatore", district: "Coimbatore", pin: "641402", ref: "Instagram", reg: 160,
    med: {}, cc: "Crooked front teeth — on braces, monthly review", hpi: ["", "", [], [], "", false], past: [["Ortho"], "1 month ago", [], "Twice daily, ortho brush"],
    f: [[13, "ortho", "Bracket"], [12, "ortho", "Bracket"], [11, "ortho", "Bracket"], [21, "ortho", "Bracket"], [22, "ortho", "Bracket"], [23, "ortho", "Bracket"], [18, "missing"], [28, "missing"]],
    io: ["Fair", ["Inflamed"], "Mild", "None"], ortho: { malocclusion: "Class I", crowding: true, overjet: "3 mm", overbite: "2 mm", midline: "Upper shifted 1 mm left" },
    vit: [116, 74, 72], dx: [["Malocclusion", [12, 22]]], plan: [["Braces", null, "Phase 1", "In Progress"]], est: "Accepted", rx: null, paid: 0.55,
  },
  {
    name: "Lakshmi R", age: 46, gender: "Female", occ: "School Teacher", marital: "Married", phone: "9876543210", door: "No. 24, Vivekananda Street", area: "Gandhipuram", city: "Coimbatore", district: "Coimbatore", pin: "641012", ref: "Friend", reg: 75,
    med: { diabetes: "Type 2 for 6 years, on Metformin 500 mg BD — controlled", bp: "Hypertension, on Amlodipine 5 mg", others: "Allergic rhinitis — seasonal; takes Cetirizine occasionally" },
    allergies: "Penicillin", curMeds: "Metformin 500 mg BD, Amlodipine 5 mg OD",
    cc: "Pain in lower right back tooth for 1 week", hpi: ["Sudden", "1 week", ["Throbbing"], ["Hot", "Sweet", "Biting"], "Paracetamol gives partial relief", false],
    past: [["Extraction", "Filling"], "2 years ago", ["Bruxism"], "Twice daily, medium brush"],
    f: [[36, "missing"], [46, "missing"], [11, "fractured", "Enamel"], [16, "filled", "Composite"], [21, "discolored", "Intrinsic"], [31, "wasting", "Attrition"], [41, "wasting", "Attrition"], [31, "mobility", "Grade II"], [47, "caries"]],
    io: ["Fair", ["Inflamed"], "Moderate", "Tea/coffee"], ortho: { midline: "Coinciding" }, vit: [138, 88, 80, 146, 7.1],
    dx: [["Irreversible Pulpitis", [47]], ["Fractured Tooth", [11]], ["Partially Edentulous", [36, 46]]],
    plan: [["RCT", 47, "Urgent", "In Progress"], ["Crown — PFM", 47, "Phase 1", "Planned"], ["Composite Filling", 11, "Phase 1", "Completed"], ["Implant", 36, "Phase 2", "Planned"], ["Scaling & Polishing", null, "Phase 1", "Completed"]],
    planB: [["RCT", 47, "Urgent", "In Progress"], ["Crown — Metal", 47, "Phase 1", "Planned"], ["Composite Filling", 11, "Phase 1", "Completed"], ["Bridge (per unit)", 35, "Phase 2", "Planned"], ["Bridge (per unit)", 36, "Phase 2", "Planned"], ["Bridge (per unit)", 37, "Phase 2", "Planned"]],
    est: "Accepted", rx: "Post-RCT", paid: 0.45,
  },
  {
    name: "Saraswathi P", age: 72, gender: "Female", occ: "Retired", marital: "Widowed", phone: "9842233445", door: "2, Agraharam Street", area: "Srirangam", city: "Tiruchirappalli", district: "Tiruchirappalli", pin: "620006", ref: "Family", reg: 270,
    med: { bp: "Hypertension, on Losartan 50 mg", cardiovascular: "Pacemaker since 2019; on Clopidogrel" },
    cc: "Complete denture loose and painful", hpi: ["Gradual", "3 months", ["Dull"], ["Biting"], "Removes denture at night", false], past: [["Prosthesis", "Extraction"], "4 years ago", [], "Denture cleaning daily"],
    f: [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28, 48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38].map((t) => [t, "missing"] as [number, FindingType]),
    io: ["Fair", ["Healthy"], "None", "None"], vit: [142, 86, 70, 118], dx: [["Completely Edentulous", []]],
    plan: [["Complete Denture", null, "Phase 1", "In Progress"]], est: "Accepted", rx: null, paid: 0.5,
  },
  {
    name: "Mohammed Irfan", age: 45, gender: "Male", occ: "Shop Owner", marital: "Married", phone: "9791122334", door: "17, Big Bazaar Street", area: "Town Hall", city: "Coimbatore", district: "Coimbatore", pin: "641001", ref: "Walk-in", reg: 1,
    med: { others: "Hepatitis B carrier — use full barrier precautions" },
    cc: "Swelling in the lower left jaw", hpi: ["Sudden", "2 days", ["Throbbing"], ["Biting"], "", true], past: [[], "Never", ["Smoking", "Tobacco/pan chewing"], "Once daily"],
    f: [[38, "caries"], [36, "caries"], [37, "fractured", "Enamel"]], io: ["Poor", ["Bleeding", "Inflamed"], "Heavy", "Tobacco"],
    vit: [130, 84, 92, 124], dx: [["Periapical Abscess", [36]], ["Impacted Tooth", [38]]],
    plan: [["IOPA X-ray", 36, "Urgent", "Completed"], ["RCT", 36, "Urgent", "Planned"], ["Surgical / Impaction Extraction", 38, "Phase 1", "Planned"]], est: "Draft", rx: "Pain & Swelling", paid: null, steps: 5,
  },
  {
    name: "Gayathri Krishnan", age: 19, gender: "Female", occ: "Student", marital: "Single", phone: "9566778899", door: "33, Lakshmi Nagar", area: "Vadavalli", city: "Coimbatore", district: "Coimbatore", pin: "641041", ref: "Instagram", reg: 0,
    med: {}, cc: "Wants a dental check-up and cleaning", hpi: ["", "", [], [], "", false], past: [[], "3 years ago", [], "Twice daily"],
    f: [], io: ["Good", ["Healthy"], "Mild", "None"], vit: [106, 70, 76], dx: [],
    plan: [], est: null, rx: null, paid: null, steps: 3,
  },
];

// Lakshmi R must land on OP …00042 (index 11 → 31 + 11)
const OP_START = 31;

function medical(spec: Spec): MedicalHistory {
  const keys: ConditionKey[] = ["diabetes", "bp", "thyroid", "cardiovascular", "gastrointestinal", "respiratory", "others"];
  return {
    conditions: Object.fromEntries(keys.map((k) => [k, { yes: !!spec.med[k], note: spec.med[k] || "" }])) as MedicalHistory["conditions"],
    allergies: spec.allergies || "",
    currentMedications: spec.curMeds || "",
    pregnancy: spec.gender === "Female" ? spec.preg || "No" : "",
  };
}

export function emptyExam(): ClinicalExam {
  return {
    dentition: "permanent",
    findings: {},
    intraOral: { softTissue: "", gingiva: [], tongue: "", palate: "", oralHygiene: "", calculus: "", stains: "", halitosis: false, notes: "" },
    teethCountOverride: null,
    ortho: { malocclusion: "", crowding: false, spacing: false, overjet: "", overbite: "", crossbite: false, midline: "", notes: "" },
    extraOral: { faceSymmetry: "", tmj: [], lymphNodes: "", lips: "" },
    perio: { pocketDepth: "", bop: false, notes: "" },
    vitals: {},
    investigations: [],
  };
}

export function buildSeed(): DB {
  const today = todayISO();
  const year = today.slice(0, 4);
  const yearStart = `${year}-01-01`;
  const pad = (n: number) => String(n).padStart(5, "0");
  const db: DB = {
    version: 1,
    patients: [], visits: [], caseSheets: [], procedures: PROCEDURES, plans: [], estimates: [], medicines: MEDICINES, prescriptions: [],
    rxTemplates: RX_TEMPLATES, appointments: [], invoices: [], labOrders: [], recalls: [], consentTemplates: CONSENT_TEMPLATES, consents: [],
    attachments: [], audit: [], settings: defaultSettings(),
    counters: { op: { [year]: OP_START + SPECS.length - 1 }, inv: { [year]: 0 }, est: { [year]: 0 }, rcpt: { [year]: 0 } },
  };
  const nextInv = () => `INV-${year}-${pad(++db.counters.inv[year])}`;
  const nextEst = () => `EST-${year}-${pad(++db.counters.est[year])}`;
  const nextRcpt = () => `RCP-${year}-${pad(++db.counters.rcpt[year])}`;

  SPECS.forEach((s, i) => {
    let reg = addDays(today, -s.reg);
    if (reg < yearStart) reg = yearStart;
    const p: Patient = {
      ...base(reg, "Reception"),
      opNumber: `GDC-${year}-${pad(OP_START + i)}`,
      name: s.name, age: s.age, gender: s.gender, occupation: s.occ, maritalStatus: s.marital, phone: s.phone,
      address: { door: s.door, area: s.area, city: s.city, district: s.district, state: "Tamil Nadu", pin: s.pin },
      emergencyName: s.age < 18 ? `${s.name.split(" ")[1] || "Parent"} Kumar` : "", emergencyPhone: s.age < 18 ? "9600112244" : "",
      guardianName: s.age < 18 ? "Rajesh Kumar (Father)" : "",
      referredBy: s.ref, registeredAt: reg, consentToStore: true,
    };
    db.patients.push(p);
    const visit: Visit = { ...base(reg), patientId: p.id, visitNo: 1, date: reg };
    db.visits.push(visit);
    if (s.reg > 20) db.visits.push({ ...base(addDays(today, -Math.min(10, s.reg - 1))), patientId: p.id, visitNo: 2, date: addDays(today, -Math.min(10, s.reg - 1)) });

    const exam = emptyExam();
    exam.dentition = s.dentition || "permanent";
    for (const [t, type, detail] of s.f) {
      const k = String(t);
      exam.findings[k] = [...(exam.findings[k] || []), { type, detail }];
    }
    exam.intraOral = { ...exam.intraOral, oralHygiene: s.io[0], gingiva: s.io[1], calculus: s.io[2], stains: s.io[3], tongue: "Normal", palate: "Normal", softTissue: "No abnormality detected", halitosis: s.io[0] === "Poor" };
    exam.ortho = { ...exam.ortho, ...(s.ortho || {}) };
    exam.extraOral = { faceSymmetry: s.hpi[5] ? "Diffuse swelling, left lower face" : "Symmetrical", tmj: [], lymphNodes: s.hpi[5] ? "Submandibular, tender" : "Not palpable", lips: "Competent" };
    exam.perio = { pocketDepth: s.io[0] === "Poor" ? "4–6 mm in lower anteriors" : "2–3 mm", bop: s.io[1].includes("Bleeding"), notes: "" };
    exam.vitals = { bpSys: s.vit[0], bpDia: s.vit[1], pulse: s.vit[2], rbs: s.vit[3] ?? null, hba1c: s.vit[4] ?? null };
    exam.investigations = s.f.length ? ["IOPA X-ray"] : [];
    if (s.plan.some((l) => l[0] === "Implant")) exam.investigations.push("OPG", "CBCT", "RBS");

    const steps = s.steps ?? 5;
    const cs: CaseSheet = {
      ...base(reg),
      patientId: p.id,
      visitId: visit.id,
      medical: medical(s),
      dental: {
        chiefComplaint: s.cc,
        hpi: { onset: s.hpi[0], duration: s.hpi[1], painType: s.hpi[2], triggers: s.hpi[3], relieving: s.hpi[4], swelling: s.hpi[5], notes: "" },
        past: { procedures: s.past[0], lastVisit: s.past[1], habits: s.past[2], brushing: s.past[3], notes: "" },
      },
      exam: steps >= 4 ? exam : emptyExam(),
      diagnoses: steps >= 5 ? s.dx.map(([text, teeth]) => ({ id: uid(), date: reg, text, teeth, kind: "provisional" as const })) : [],
      steps: { 1: true, 2: steps >= 2, 3: steps >= 3, 4: steps >= 4, 5: steps >= 5 && s.dx.length > 0 },
    };
    db.caseSheets.push(cs);

    const mkPlan = (label: string, lines: PlanLine[], selected: boolean): TreatmentPlan => ({
      ...base(reg),
      patientId: p.id, label, selected,
      items: lines.map(([proc, tooth, phase, status]) => {
        const pr = P(proc);
        const log = status === "Completed" || status === "In Progress"
          ? [{ id: uid(), date: addDays(today, -7), done: status === "Completed" ? `${proc} completed` : `${proc} — session 1 (access opening, BMP)`, la: pr.category === "Surgical" || proc.startsWith("RCT") ? "2% Lignocaine with adrenaline 1:80,000, 1.8 ml" : "None", materials: proc.includes("Filling") ? "Composite A2 shade" : proc === "RCT" ? "Ca(OH)₂ dressing, Cavit" : "", notes: "", nextStep: status === "Completed" ? "" : "Next session in 1 week" }]
          : [];
        return { id: uid(), tooth, procedureId: pr.id, phase, sessions: pr.sessions, notes: "", status, log };
      }),
    });
    let planA: TreatmentPlan | null = null;
    if (s.plan.length) {
      planA = mkPlan("Plan A", s.plan, true);
      db.plans.push(planA);
      if (s.planB) db.plans.push(mkPlan("Plan B", s.planB, false));
    }

    let estimate: Estimate | null = null;
    if (s.est && planA) {
      estimate = {
        ...base(addDays(reg, 0)),
        number: nextEst(), patientId: p.id, planId: planA.id, date: reg, validUntil: addDays(reg, 30), status: s.est,
        items: planA.items.map((it) => {
          const pr = db.procedures.find((x) => x.id === it.procedureId)!;
          return { id: uid(), procedure: pr.name, tooth: it.tooth, qty: 1, unitPrice: pr.price, discType: "amount" as const, discValue: 0 };
        }),
        overallDiscType: "percent", overallDiscValue: s.est === "Accepted" && planA.items.length > 2 ? 5 : 0, taxPct: 0,
        instalments: planA.items.some((it) => ["Braces", "Implant"].includes(db.procedures.find((x) => x.id === it.procedureId)!.name))
          ? [0, 30, 60, 90].map((d) => ({ id: uid(), date: addDays(reg, d), amount: 0, note: d === 0 ? "On starting treatment" : `Month ${d / 30}` }))
          : [],
        invoiceId: null,
      };
      if (estimate.instalments.length) {
        const total = estimate.items.reduce((a, b) => a + b.unitPrice * b.qty, 0);
        estimate.instalments.forEach((x) => (x.amount = Math.round(total / estimate!.instalments.length)));
      }
      db.estimates.push(estimate);
    }

    if (s.rx) {
      const tpl = RX_TEMPLATES.find((t) => t.name === s.rx)!;
      const rxDate = addDays(today, s.reg <= 1 ? 0 : -7);
      const rx: Prescription = {
        ...base(rxDate), patientId: p.id, date: rxDate, diagnosis: s.dx.map((d) => `${d[0]}${d[1].length ? ` (${d[1].join(", ")})` : ""}`).join("; "),
        items: tpl.items
          .filter((ti) => {
            // keep seed safe: never give a penicillin to a penicillin-allergic patient
            const med = MEDICINES.find((m) => m.id === ti.medicineId)!;
            return !(s.allergies && med.allergyTags.some((t) => s.allergies!.toLowerCase().includes(t)));
          })
          .map((ti) => {
            const med = MEDICINES.find((m) => m.id === ti.medicineId)!;
            return { id: uid(), medicineId: med.id, name: med.name, strength: med.strength, form: med.form, dosage: ti.dosage, timing: ti.timing, days: ti.days, qty: rxQty(ti.dosage, ti.days, med.form), instructions: ti.instructions };
          }),
        advice: tpl.advice, reviewDate: addDays(rxDate, 7), bilingual: true,
      };
      db.prescriptions.push(rx);
    }

    if (s.paid != null && planA) {
      const billDate = addDays(today, -Math.min(s.reg, 6) + (i % 3 === 0 ? 0 : 0));
      const done = planA.items.filter((it) => it.status !== "Planned");
      const est = estimate && estimate.status === "Accepted" ? estimate : null;
      const lines = (est ? est.items : done.map((it) => {
        const pr = db.procedures.find((x) => x.id === it.procedureId)!;
        return { id: uid(), procedure: pr.name, tooth: it.tooth, qty: 1, unitPrice: pr.price, discType: "amount" as const, discValue: 0 };
      })).map((l) => ({ id: uid(), description: l.procedure, tooth: l.tooth, qty: l.qty, unitPrice: l.unitPrice, discount: 0, treatmentItemId: null }));
      lines.unshift({ id: uid(), description: "Consultation", tooth: null, qty: 1, unitPrice: 300, discount: 0, treatmentItemId: null });
      const inv: Invoice = { ...base(billDate, "Reception"), number: nextInv(), patientId: p.id, date: billDate, items: lines, discount: 0, taxPct: 0, payments: [], cancelled: false, estimateId: est?.id ?? null, notes: "" };
      const total = lines.reduce((a, l) => a + l.qty * l.unitPrice - l.discount, 0);
      const paid = Math.round((total * s.paid) / 100) * 100;
      if (paid > 0) {
        const modes: PayMode[] = ["UPI", "Cash", "Card", "Bank Transfer"];
        const first = s.paid === 1 ? paid : Math.round(paid * 0.6 / 100) * 100;
        inv.payments.push({ id: uid(), date: billDate, amount: first, mode: modes[i % 4], ref: modes[i % 4] === "UPI" ? `UPI${(4300000 + i * 7919).toString()}` : "", receiptNo: nextRcpt() });
        if (paid - first > 0) inv.payments.push({ id: uid(), date: today, amount: paid - first, mode: modes[(i + 1) % 4], ref: "", receiptNo: nextRcpt() });
      }
      if (est) est.invoiceId = inv.id;
      db.invoices.push(inv);
    }
  });

  // ---- A week of appointments ----
  const pid = (name: string) => db.patients.find((p) => p.name === name)!.id;
  const A = (name: string, dayOffset: number, time: string, duration: number, purpose: string, status: ApptStatus, token?: number, walkIn = false) => {
    let date = addDays(today, dayOffset);
    const appt: Appointment = { ...base(addDays(date, -2), "Reception"), patientId: pid(name), date, time, duration, purpose, notes: "", status, token: token ?? null, walkIn, treatmentItemId: null };
    db.appointments.push(appt);
  };
  // today
  A("Ramesh Babu", 0, "10:00", 30, "Implant consultation & CBCT review", "Completed", 1);
  A("Priya Venkatesh", 0, "10:30", 15, "Review — composite fillings", "Completed", 2);
  A("Lakshmi R", 0, "11:00", 45, "RCT — session 2 (47)", "In Chair", 3);
  A("Mohammed Irfan", 0, "11:45", 30, "Swelling — RCT start (36)", "Checked-in", 4, true);
  A("Gayathri Krishnan", 0, "12:30", 30, "Check-up & cleaning", "Confirmed", 5);
  A("Karthik Rajan", 0, "17:00", 45, "RCT — obturation (46)", "Scheduled", 6);
  A("Kavitha Ganesan", 0, "17:45", 30, "Composite filling (16)", "Scheduled", 7);
  A("Vignesh Raja", 0, "18:30", 15, "Braces — monthly adjustment", "Confirmed", 8);
  // past days
  A("Senthil Nathan", -1, "10:30", 45, "Crown preparation (11)", "Completed");
  A("Anitha Joseph", -1, "11:30", 30, "Scaling & polishing", "Completed");
  A("Murugan S", -1, "17:30", 30, "Scaling — review", "No-show");
  A("Meenakshi Sundaram", -2, "11:00", 45, "Partial denture — jaw relation", "Completed");
  A("Saraswathi P", -2, "17:00", 30, "Complete denture — try-in", "Completed");
  A("Karthik Rajan", -3, "10:30", 60, "RCT — access opening (46)", "Completed");
  A("Divya Bharathi", -3, "12:00", 30, "Gum bleeding — consultation", "Completed");
  A("Lakshmi R", -4, "17:00", 45, "RCT — session 1 (47)", "Completed");
  A("Arjun Kumar", -4, "18:00", 30, "Ortho consultation", "Completed");
  A("Vignesh Raja", -5, "11:00", 15, "Braces — wire change", "No-show");
  // upcoming
  A("Senthil Nathan", 1, "10:30", 30, "Zirconia crown cementation (11)", "Confirmed");
  A("Divya Bharathi", 1, "11:15", 45, "Scaling & polishing", "Scheduled");
  A("Arjun Kumar", 2, "17:00", 45, "Pulpectomy (84)", "Scheduled");
  A("Meenakshi Sundaram", 2, "11:00", 45, "Partial denture — try-in", "Scheduled");
  A("Murugan S", 3, "10:30", 30, "Extraction (31)", "Scheduled");
  A("Saraswathi P", 3, "17:30", 30, "Complete denture — insertion", "Scheduled");
  A("Lakshmi R", 6, "11:00", 45, "RCT — obturation (47)", "Scheduled");
  A("Anitha Joseph", 4, "11:00", 60, "Teeth whitening", "Scheduled");
  // shift any appointment landing on a Sunday to Monday
  for (const a of db.appointments) {
    const wd = new Date(a.date + "T00:00:00Z").getUTCDay();
    if (wd === 0 && a.date !== today) a.date = addDays(a.date, a.date < today ? -1 : 1);
  }

  // ---- Lab orders ----
  const lab = (name: string, workType: string, tooth: string, shade: string, labName: string, sent: number, due: number, status: LabOrder["status"], charge: number) =>
    db.labOrders.push({ ...base(addDays(today, sent)), patientId: pid(name), workType, tooth, shade, lab: labName, sentDate: addDays(today, sent), dueDate: addDays(today, due), status, charge });
  lab("Senthil Nathan", "Crown — Zirconia", "11", "A2", "Precision Dental Lab, Coimbatore", -1, 2, "Sent", 4500);
  lab("Saraswathi P", "Complete Denture", "Upper & lower", "—", "Smile Craft Dental Lab", -6, 1, "Received", 6000);

  // ---- Recalls ----
  const recall = (name: string, due: number, reason: string, status: Recall["status"] = "Due") =>
    db.recalls.push({ ...base(today), patientId: pid(name), dueDate: addDays(today, due), reason, status });
  recall("Priya Venkatesh", 170, "6-month check-up");
  recall("Anitha Joseph", 3, "6-month scaling recall");
  recall("Murugan S", -2, "Periodontal review", "Contacted");
  recall("Divya Bharathi", 10, "Post-scaling review (pregnancy — 2nd trimester)");
  recall("Ramesh Babu", 5, "HbA1c report before implant");

  db.audit.push({ id: uid(), at: new Date().toISOString(), user: "System", role: "doctor", action: "create", entity: "Seed data", detail: "Demo clinic data loaded" });
  return db;
}

export function rxQty(dosage: string, days: number, form: string): number {
  if (form === "Mouthwash" || form === "Gel" || form === "Syrup") return 1;
  if (dosage === "SOS") return Math.max(1, Math.ceil(days * 1.5));
  const perDay = dosage.split("-").reduce((a, b) => a + (Number(b) || 0), 0);
  return perDay * days;
}
