import type { ClinicalExam, FindingType, ToothFinding } from "./types";

export const PERM_UPPER = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
export const PERM_LOWER = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
export const PRIM_UPPER = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
export const PRIM_LOWER = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];
export const MIXED_UPPER = [16, 55, 54, 53, 12, 11, 21, 22, 63, 64, 65, 26];
export const MIXED_LOWER = [46, 85, 84, 83, 42, 41, 31, 32, 73, 74, 75, 36];

export function arches(d: ClinicalExam["dentition"]) {
  if (d === "primary") return { upper: PRIM_UPPER, lower: PRIM_LOWER };
  if (d === "mixed") return { upper: MIXED_UPPER, lower: MIXED_LOWER };
  return { upper: PERM_UPPER, lower: PERM_LOWER };
}

export function isPrimary(t: number) {
  return Math.floor(t / 10) >= 5;
}
export function toothKind(t: number): "molar" | "premolar" | "canine" | "incisor" {
  const n = t % 10;
  if (isPrimary(t)) return n >= 4 ? "molar" : n === 3 ? "canine" : "incisor";
  if (n >= 6) return "molar";
  if (n >= 4) return "premolar";
  if (n === 3) return "canine";
  return "incisor";
}
export function toothName(t: number) {
  const q = Math.floor(t / 10) % 4 || 4;
  const side = q === 1 || q === 4 ? "right" : "left";
  const jaw = q === 1 || q === 2 ? "Upper" : "Lower";
  const n = t % 10;
  const names: Record<number, string> = isPrimary(t)
    ? { 1: "central incisor", 2: "lateral incisor", 3: "canine", 4: "first molar", 5: "second molar" }
    : { 1: "central incisor", 2: "lateral incisor", 3: "canine", 4: "first premolar", 5: "second premolar", 6: "first molar", 7: "second molar", 8: "third molar" };
  return `${jaw} ${side} ${names[n]}${isPrimary(t) ? " (primary)" : ""}`;
}

/** Palmer notation label for an FDI tooth number */
export function palmer(t: number): string {
  const q = Math.floor(t / 10);
  const n = t % 10;
  const label = q >= 5 ? "ABCDE"[n - 1] : String(n);
  const quad = q > 4 ? q - 4 : q;
  if (quad === 1) return `${label}┘`;
  if (quad === 2) return `└${label}`;
  if (quad === 4) return `${label}┐`;
  return `┌${label}`;
}
export function toothLabel(t: number, notation: "FDI" | "Palmer") {
  return notation === "FDI" ? String(t) : palmer(t);
}

export const FINDINGS: Record<FindingType, { label: string; color: string; details?: string[]; detailLabel?: string; recommended?: boolean }> = {
  missing: { label: "Missing", color: "#9CA3AF" },
  filled: { label: "Filled", color: "#5B8DEF", details: ["Composite", "GIC", "Amalgam"], detailLabel: "Material" },
  fractured: { label: "Fractured", color: "#DC2626", details: ["Enamel", "Dentin", "Pulp involved"], detailLabel: "Type" },
  discolored: { label: "Discolored", color: "#C59A4A", details: ["Intrinsic", "Extrinsic"], detailLabel: "Nature" },
  wasting: { label: "Wasting Disease", color: "#9B7BF7", details: ["Attrition", "Abrasion", "Erosion", "Abfraction"], detailLabel: "Type" },
  mobility: { label: "Mobility", color: "#E9A23B", details: ["Grade I", "Grade II", "Grade III"], detailLabel: "Grade" },
  caries: { label: "Decayed / Caries", color: "#7C2D12", recommended: true },
  ortho: { label: "Ortho", color: "#07767B", details: ["Bracket", "Rotated", "Malposed"], detailLabel: "Note" },
};
export const FINDING_ORDER: FindingType[] = ["missing", "filled", "fractured", "discolored", "wasting", "mobility", "caries", "ortho"];

export function teethWith(findings: Record<string, ToothFinding[]>, type: FindingType): number[] {
  return Object.entries(findings)
    .filter(([, fs]) => fs.some((f) => f.type === type))
    .map(([t]) => Number(t))
    .sort((a, b) => a - b);
}

export function teethPresent(exam: ClinicalExam): number {
  if (exam.teethCountOverride != null && exam.teethCountOverride > 0) return exam.teethCountOverride;
  const { upper, lower } = arches(exam.dentition);
  const all = [...upper, ...lower];
  const missing = teethWith(exam.findings, "missing").filter((t) => all.includes(t));
  return all.length - missing.length;
}

export function dmft(exam: ClinicalExam) {
  const d = teethWith(exam.findings, "caries").filter((t) => !isPrimary(t));
  const m = teethWith(exam.findings, "missing").filter((t) => !isPrimary(t));
  const f = teethWith(exam.findings, "filled").filter((t) => !isPrimary(t) && !d.includes(t));
  const set = new Set([...d, ...m, ...f]);
  return { D: d.length, M: m.length, F: f.length, total: set.size };
}

function groupBy(findings: Record<string, ToothFinding[]>, type: FindingType) {
  const map = new Map<string, number[]>();
  for (const [t, fs] of Object.entries(findings)) {
    for (const f of fs) if (f.type === type) {
      const k = f.detail || "";
      map.set(k, [...(map.get(k) || []), Number(t)]);
    }
  }
  return [...map.entries()].map(([k, ts]) => [k, ts.sort((a, b) => a - b)] as const);
}

/** Auto-generated summary line, e.g. "Teeth present: 28 · Missing: 36, 46 · ..." */
export function examSummary(exam: ClinicalExam, opts: { caries?: boolean } = {}): string {
  const parts: string[] = [`Teeth present: ${teethPresent(exam)}`];
  const list = (ts: number[]) => ts.join(", ");
  const miss = teethWith(exam.findings, "missing");
  if (miss.length) parts.push(`Missing: ${list(miss)}`);
  const filled = teethWith(exam.findings, "filled");
  if (filled.length) parts.push(`Filled: ${list(filled)}`);
  const fr = teethWith(exam.findings, "fractured");
  if (fr.length) parts.push(`Fractured: ${list(fr)}`);
  const dis = teethWith(exam.findings, "discolored");
  if (dis.length) parts.push(`Discolored: ${list(dis)}`);
  for (const [k, ts] of groupBy(exam.findings, "wasting")) parts.push(`Wasting${k ? ` (${k})` : ""}: ${list(ts)}`);
  for (const [k, ts] of groupBy(exam.findings, "mobility")) parts.push(`Mobility${k ? ` ${k.replace("Grade", "Gr")}` : ""}: ${list(ts)}`);
  if (opts.caries !== false) {
    const c = teethWith(exam.findings, "caries");
    if (c.length) parts.push(`Caries: ${list(c)}`);
  }
  const o = teethWith(exam.findings, "ortho");
  if (o.length || exam.ortho.malocclusion) parts.push(`Ortho: ${[exam.ortho.malocclusion, o.length ? list(o) : ""].filter(Boolean).join(" · ")}`);
  return parts.join(" · ");
}

export function orthoSummary(exam: ClinicalExam): string {
  const o = exam.ortho;
  const bits = [
    o.malocclusion && `Malocclusion ${o.malocclusion}`,
    o.crowding && "Crowding",
    o.spacing && "Spacing",
    o.overjet && `Overjet ${o.overjet}`,
    o.overbite && `Overbite ${o.overbite}`,
    o.crossbite && "Crossbite",
    o.midline && `Midline: ${o.midline}`,
  ].filter(Boolean);
  return bits.length ? bits.join(" · ") : "No orthodontic findings";
}

export function intraOralSummary(exam: ClinicalExam): string {
  const io = exam.intraOral;
  const bits = [
    io.oralHygiene && `Oral hygiene ${io.oralHygiene}`,
    io.gingiva.length ? `Gingiva: ${io.gingiva.join(", ")}` : "",
    io.calculus && `Calculus ${io.calculus}`,
    io.stains && `Stains ${io.stains}`,
    io.halitosis ? "Halitosis" : "",
    io.softTissue && `Soft tissue: ${io.softTissue}`,
    io.tongue && `Tongue: ${io.tongue}`,
    io.palate && `Palate: ${io.palate}`,
  ].filter(Boolean);
  return bits.length ? bits.join(" · ") : "Not recorded";
}

export const DIAGNOSIS_PICKS = [
  "Dental Caries",
  "Reversible Pulpitis",
  "Irreversible Pulpitis",
  "Periapical Abscess",
  "Chronic Gingivitis",
  "Chronic Periodontitis",
  "Impacted Tooth",
  "Fractured Tooth",
  "Attrition",
  "Malocclusion",
  "Dentin Hypersensitivity",
  "Partially Edentulous",
  "Completely Edentulous",
];
