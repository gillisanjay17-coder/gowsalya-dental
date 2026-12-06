import { useMemo, useState, type KeyboardEvent } from "react";
import { arches, FINDINGS, FINDING_ORDER, isPrimary, toothKind, toothLabel, toothName } from "@/lib/dental";
import type { ClinicalExam, FindingType, ToothFinding } from "@/lib/types";
import { cn } from "@/lib/utils";

const SIZE = { molar: 34, premolar: 27, canine: 25, incisor: 23 } as const;

interface Pos {
  t: number;
  x: number;
  y: number;
  rot: number;
  w: number;
  lx: number;
  ly: number;
}

function layout(teeth: number[], upper: boolean, cx: number, cy: number, rx: number, ry: number): Pos[] {
  const weights = teeth.map((t) => SIZE[toothKind(t)] * (isPrimary(t) ? 0.92 : 1));
  const total = weights.reduce((a, b) => a + b, 0);
  const from = 12, to = 168; // degrees
  let acc = 0;
  return teeth.map((t, i) => {
    const mid = acc + weights[i] / 2;
    acc += weights[i];
    const deg = from + ((to - from) * mid) / total;
    const th = (deg * Math.PI) / 180;
    const x = cx - rx * Math.cos(th);
    const y = upper ? cy - ry * Math.sin(th) : cy + ry * Math.sin(th);
    // normal direction (outwards)
    const nx = -Math.cos(th) / rx;
    const ny = (upper ? -Math.sin(th) : Math.sin(th)) / ry;
    const nl = Math.hypot(nx, ny);
    const rot = (Math.atan2(ny / nl, nx / nl) * 180) / Math.PI + 90;
    const lw = weights[i] / 2 + 16;
    return { t, x, y, rot, w: weights[i], lx: x + (nx / nl) * lw, ly: y + (ny / nl) * lw };
  });
}

export function findingFill(fs: ToothFinding[] | undefined) {
  if (!fs?.length) return null;
  const primary = FINDING_ORDER.find((k) => fs.some((f) => f.type === k))!;
  return FINDINGS[primary].color;
}

function ToothShape({ kind, w, fill, missing, selected }: { kind: ReturnType<typeof toothKind>; w: number; fill: string | null; missing: boolean; selected: boolean }) {
  const h = kind === "molar" ? w * 0.92 : kind === "premolar" ? w * 0.95 : w * 1.12;
  const r = kind === "incisor" ? w * 0.32 : kind === "canine" ? w * 0.42 : w * 0.3;
  const base = missing ? "transparent" : fill ?? "var(--card)";
  return (
    <g>
      {selected && <rect x={-w / 2 - 5} y={-h / 2 - 5} width={w + 10} height={h + 10} rx={r + 5} fill="none" stroke="var(--primary)" strokeWidth={2.5} />}
      <rect
        x={-w / 2}
        y={-h / 2}
        width={w}
        height={h}
        rx={r}
        fill={base}
        fillOpacity={fill && !missing ? 0.9 : 1}
        stroke={missing ? "#9CA3AF" : fill ? "rgba(0,0,0,.12)" : "var(--border)"}
        strokeWidth={missing ? 1.6 : 1.2}
        strokeDasharray={missing ? "4 3" : undefined}
      />
      {!missing && (
        <g stroke={fill ? "rgba(255,255,255,.75)" : "#CBD2D0"} strokeWidth={1.3} fill="none" strokeLinecap="round">
          {kind === "molar" && (
            <>
              <path d={`M${-w * 0.22} 0 H${w * 0.22}`} />
              <path d={`M0 ${-h * 0.2} V${h * 0.2}`} />
            </>
          )}
          {kind === "premolar" && <path d={`M${-w * 0.18} 0 H${w * 0.18}`} />}
          {kind === "canine" && <path d={`M${-w * 0.14} ${h * 0.1} L0 ${-h * 0.14} L${w * 0.14} ${h * 0.1}`} />}
          {kind === "incisor" && <path d={`M${-w * 0.2} ${-h * 0.18} H${w * 0.2}`} />}
        </g>
      )}
    </g>
  );
}

export interface ToothChartProps {
  exam: Pick<ClinicalExam, "dentition" | "findings">;
  notation?: "FDI" | "Palmer";
  selected?: number | null;
  onSelect?: (t: number) => void;
  highlight?: number[];
  className?: string;
  hideCaries?: boolean;
  showLegend?: boolean;
  compact?: boolean;
}

export function ToothChart({ exam, notation = "FDI", selected, onSelect, highlight, className, hideCaries, showLegend = true, compact }: ToothChartProps) {
  const { upper, lower } = arches(exam.dentition);
  const W = 540, H = 470;
  const pos = useMemo(
    () => [...layout(upper, true, W / 2, 222, 222, 178), ...layout(lower, false, W / 2, 250, 222, 178)],
    [upper, lower],
  );
  const [hover, setHover] = useState<number | null>(null);
  const findings = exam.findings;

  const onKey = (e: KeyboardEvent, t: number) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelect?.(t);
    }
  };

  const typesPresent = new Set(Object.values(findings).flat().map((f) => f.type));

  return (
    <div className={cn("w-full", className)}>
      <svg viewBox={`0 0 ${W} ${H}`} className="mx-auto block w-full" style={{ maxHeight: compact ? 300 : 460 }} role="group" aria-label="Dental chart">
        <defs>
          <radialGradient id="gum" cx="50%" cy="50%" r="60%">
            <stop offset="0%" stopColor="var(--primary-soft)" stopOpacity="0" />
            <stop offset="100%" stopColor="var(--primary-soft)" stopOpacity=".9" />
          </radialGradient>
        </defs>
        <ellipse cx={W / 2} cy={236} rx={168} ry={140} fill="url(#gum)" />
        <text x={W / 2} y={150} textAnchor="middle" className="fill-[var(--muted-foreground)]" fontSize="12" fontWeight={600}>Upper</text>
        <text x={W / 2} y={330} textAnchor="middle" className="fill-[var(--muted-foreground)]" fontSize="12" fontWeight={600}>Lower</text>
        <text x={58} y={240} textAnchor="middle" className="fill-[var(--muted-foreground)]" fontSize="12" fontWeight={700}>R</text>
        <text x={W - 58} y={240} textAnchor="middle" className="fill-[var(--muted-foreground)]" fontSize="12" fontWeight={700}>L</text>
        <line x1={W / 2} y1={160} x2={W / 2} y2={316} stroke="var(--border)" strokeDasharray="3 4" />
        <line x1={120} y1={236} x2={W - 120} y2={236} stroke="var(--border)" strokeDasharray="3 4" />

        {pos.map((p) => {
          let fs = findings[String(p.t)] || [];
          if (hideCaries) fs = fs.filter((f) => f.type !== "caries");
          const missing = fs.some((f) => f.type === "missing");
          const fill = missing ? null : findingFill(fs.filter((f) => f.type !== "missing"));
          const kind = toothKind(p.t);
          const sel = selected === p.t;
          const hl = highlight?.includes(p.t);
          const mob = fs.find((f) => f.type === "mobility");
          const label = toothLabel(p.t, notation);
          const desc = fs.length ? fs.map((f) => `${FINDINGS[f.type].label}${f.detail ? ` (${f.detail})` : ""}`).join(", ") : "No findings";
          return (
            <g
              key={p.t}
              role={onSelect ? "button" : "img"}
              tabIndex={onSelect ? 0 : -1}
              aria-label={`Tooth ${p.t} (${toothName(p.t)}): ${desc}`}
              aria-pressed={onSelect ? sel : undefined}
              onClick={() => onSelect?.(p.t)}
              onKeyDown={(e) => onKey(e, p.t)}
              onMouseEnter={() => setHover(p.t)}
              onMouseLeave={() => setHover(null)}
              className={cn(onSelect && "cursor-pointer", "outline-none [&:focus-visible>g>g>rect:first-child]:stroke-[var(--primary)]")}
            >
              <g transform={`translate(${p.x} ${p.y}) rotate(${p.rot})`} style={{ transition: "transform .2s" }}>
                <g transform={hover === p.t && onSelect ? "scale(1.08)" : undefined}>
                  <ToothShape kind={kind} w={p.w * (isPrimary(p.t) ? 0.92 : 1)} fill={fill} missing={missing} selected={sel || !!hl} />
                </g>
                {fs.some((f) => f.type === "fractured") && (
                  <path d="M-3 -10 L2 -3 L-2 1 L3 9" stroke="#fff" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                )}
                {fs.some((f) => f.type === "ortho") && <rect x={-6} y={-3} width={12} height={6} rx={1.5} fill="#fff" stroke="#07767B" strokeWidth="1.5" />}
                {fs.length > 1 && !missing && (
                  <g transform={`translate(0 ${p.w * 0.62})`}>
                    {fs.slice(1, 4).map((f, i, arr) => (
                      <circle key={i} cx={(i - (arr.length - 1) / 2) * 7} cy={0} r={2.8} fill={FINDINGS[f.type].color} stroke="var(--card)" strokeWidth={1} />
                    ))}
                  </g>
                )}
              </g>
              {mob && (
                <g transform={`translate(${p.x + p.w * 0.42} ${p.y - p.w * 0.42})`}>
                  <circle r="8" fill="#E9A23B" />
                  <text textAnchor="middle" dy="3.2" fontSize="8.5" fontWeight={800} fill="#fff">{(mob.detail || "Grade I").replace("Grade ", "")}</text>
                </g>
              )}
              <text x={p.lx} y={p.ly + 4} textAnchor="middle" fontSize="11.5" fontWeight={sel ? 800 : 600} className={sel ? "fill-[var(--primary)]" : "fill-[var(--muted-foreground)]"}>
                {label}
              </text>
              <title>{`${p.t} · ${toothName(p.t)} — ${desc}`}</title>
            </g>
          );
        })}
      </svg>
      {showLegend && (
        <ul className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-[12px] text-muted" aria-label="Legend">
          {FINDING_ORDER.filter((k) => !(hideCaries && k === "caries")).map((k) => (
            <li key={k} className={cn("inline-flex items-center gap-1.5", !typesPresent.has(k) && "opacity-60")}>
              <LegendSwatch type={k} />
              {FINDINGS[k].label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function LegendSwatch({ type }: { type: FindingType }) {
  const c = FINDINGS[type].color;
  if (type === "missing") return <span className="inline-block h-3 w-3 rounded-[4px] border-[1.5px] border-dashed" style={{ borderColor: c }} aria-hidden />;
  return (
    <span className="relative inline-grid h-3 w-3 place-items-center rounded-[4px]" style={{ background: c }} aria-hidden>
      {type === "fractured" && <svg viewBox="0 0 12 12" className="h-3 w-3"><path d="M5 2 7 5 5 7 7 10" stroke="#fff" strokeWidth="1.4" fill="none" /></svg>}
      {type === "ortho" && <span className="h-1 w-2 rounded-[1px] bg-white" />}
    </span>
  );
}

/** Small single-tooth thumbnail used in dashboard cards */
export function ToothThumb({ t, type, label }: { t: number; type: FindingType; label?: string }) {
  const c = FINDINGS[type].color;
  const kind = toothKind(t);
  const w = 30;
  return (
    <div className="flex flex-col items-center gap-1">
      <svg viewBox="-22 -22 44 44" className="h-11 w-11" aria-hidden>
        <ToothShape kind={kind} w={w} fill={type === "missing" ? null : c} missing={type === "missing"} selected={false} />
      </svg>
      <span className="tnum text-[11.5px] font-semibold">{label ?? t}</span>
    </div>
  );
}
