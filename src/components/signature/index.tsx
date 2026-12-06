import { useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Area, AreaChart, Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import {
  AlertTriangle, ArrowUpRight, ArrowDownRight, Check, ChevronLeft, ChevronRight, Circle, CircleDot, Mic, SendHorizonal, Sparkles, X, Settings2,
  type LucideIcon,
} from "lucide-react";
import { STAGES, type Alert, type StageKey, type StageState } from "@/lib/clinic";
import { DOW, MONTHS, addDays, cn, fmtTime, todayISO, weekday } from "@/lib/utils";
import { Avatar, Button, Chip, Toggle } from "@/components/ui";
import type { ApptStatus, EstimateStatus, InvoiceStatus, Medicine } from "@/lib/types";

/* 1. Pastel KPI card ------------------------------------------------------ */
const KPI_TINTS = {
  blue: { bg: "bg-kpi-blue", line: "#5B8DEF", ink: "text-[#2F5FC4] dark:text-[#8db0f5]" },
  lavender: { bg: "bg-kpi-lav", line: "#9B7BF7", ink: "text-[#6A4BD6] dark:text-[#b9a3fa]" },
  rose: { bg: "bg-kpi-rose", line: "#F17A9B", ink: "text-[#C2456A] dark:text-[#f19ab3]" },
  butter: { bg: "bg-kpi-butter", line: "#E9B949", ink: "text-[#8A5D00] dark:text-[#e9c46a]" },
};
export function KpiCard({ tint, icon: Icon, label, value, trend, trendLabel, data, to, delay = 0 }: { tint: keyof typeof KPI_TINTS; icon: LucideIcon; label: string; value: ReactNode; trend?: number; trendLabel?: string; data: number[]; to?: string; delay?: number }) {
  const t = KPI_TINTS[tint];
  const up = (trend ?? 0) >= 0;
  const body = (
    <div className={cn("relative overflow-hidden rounded-card border border-transparent p-5 pb-0 fade-up h-full flex flex-col", t.bg, to && "transition-transform hover:-translate-y-0.5")} style={{ animationDelay: `${delay}ms` }}>
      <div className="flex items-center gap-2.5">
        <span className={cn("grid h-9 w-9 place-items-center rounded-[10px] bg-white/80 dark:bg-white/10", t.ink)}>
          <Icon className="h-[18px] w-[18px]" aria-hidden />
        </span>
        <span className="text-[13px] font-semibold text-fg/80">{label}</span>
      </div>
      <div className="mt-3 flex items-end justify-between gap-2">
        <span className="tnum text-[30px] font-semibold leading-none text-fg">{value}</span>
        {trend !== undefined && (
          <span className={cn("inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[12px] font-semibold", up ? "bg-up-bg text-up" : "bg-down-bg text-down")}>
            {up ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /> : <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />}
            {up ? "+" : "−"}
            {Math.abs(trend).toFixed(1)}%
          </span>
        )}
      </div>
      {trendLabel && <p className="mt-1 text-[12px] text-muted">{trendLabel}</p>}
      <div className="-mx-5 mt-auto h-14 pt-2" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data.map((v, i) => ({ i, v }))} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id={`g-${tint}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={t.line} stopOpacity={0.35} />
                <stop offset="100%" stopColor={t.line} stopOpacity={0} />
              </linearGradient>
            </defs>
            <Area type="monotone" dataKey="v" stroke={t.line} strokeWidth={2} fill={`url(#g-${tint})`} isAnimationActive={false} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
  return to ? (
    <Link to={to} className="block rounded-card" aria-label={`${label}: open`}>
      {body}
    </Link>
  ) : (
    body
  );
}

/* 2. Dot-matrix bar chart -------------------------------------------------- */
export function DotMatrixChart({ data, activeIndex, rows = 10, series, height = 200, unit = "" }: { data: { label: string; a: number; b?: number }[]; activeIndex: number; rows?: number; series?: [string, string]; height?: number; unit?: string }) {
  const max = Math.max(1, ...data.map((d) => d.a + (d.b ?? 0)));
  const [hover, setHover] = useState<number | null>(null);
  return (
    <div>
      {series && (
        <div className="mb-3 flex items-center gap-4 text-[12.5px] text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-primary" />{series[0]}</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[3px] bg-secondary" />{series[1]}</span>
        </div>
      )}
      <div className="flex items-end justify-between gap-2" style={{ height }} role="img" aria-label={`Chart: ${data.map((d) => `${d.label} ${d.a + (d.b ?? 0)}${unit}`).join(", ")}`}>
        {data.map((d, i) => {
          const total = d.a + (d.b ?? 0);
          const filled = Math.round((total / max) * rows);
          const aCells = total ? Math.round((d.a / total) * filled) : 0;
          const active = i === activeIndex;
          return (
            <div key={d.label} className="relative flex flex-1 flex-col items-center gap-2" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              {(hover === i || (hover === null && active)) && (
                <div className="absolute -top-9 z-10 whitespace-nowrap rounded-[8px] bg-fg px-2 py-1 text-[11.5px] font-semibold text-card">
                  {d.b !== undefined ? `${d.a} new · ${d.b} returning` : `${d.a}${unit}`}
                </div>
              )}
              <div className="flex flex-col-reverse gap-[4px]">
                {Array.from({ length: rows }).map((_, r) => {
                  const on = r < filled;
                  const isA = r < aCells;
                  return (
                    <motion.span
                      key={r}
                      initial={{ opacity: 0, scale: 0.6 }}
                      animate={{ opacity: 1, scale: 1 }}
                      transition={{ delay: i * 0.03 + r * 0.015, duration: 0.18 }}
                      className={cn(
                        "block h-[11px] w-[22px] rounded-[4px] sm:w-[26px]",
                        !on && "bg-[#E9ECED] dark:bg-white/[.06]",
                        on && !active && (isA ? "bg-primary/25" : "bg-secondary/30"),
                        on && active && (isA ? "bg-primary" : "bg-secondary"),
                      )}
                      style={on && active ? { boxShadow: "0 0 10px rgba(93,193,158,.55)" } : undefined}
                    />
                  );
                })}
              </div>
              <span className={cn("text-[12px] font-semibold", active ? "text-primary" : "text-muted")}>{d.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* 3. Donut ring card -------------------------------------------------------- */
export function Donut({ segments, center, sub, size = 170, thickness = 22 }: { segments: { name: string; value: number; color: string }[]; center: ReactNode; sub?: string; size?: number; thickness?: number }) {
  const total = segments.reduce((a, s) => a + s.value, 0);
  return (
    <div className="relative mx-auto" style={{ width: size, height: size }} role="img" aria-label={segments.map((s) => `${s.name} ${total ? Math.round((s.value / total) * 100) : 0}%`).join(", ")}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={total ? segments : [{ name: "none", value: 1, color: "var(--border)" }]} dataKey="value" innerRadius={size / 2 - thickness} outerRadius={size / 2} paddingAngle={total ? 2 : 0} cornerRadius={6} stroke="none" startAngle={90} endAngle={-270}>
            {(total ? segments : [{ color: "var(--border)" }]).map((s, i) => <Cell key={i} fill={s.color} />)}
          </Pie>
        </PieChart>
      </ResponsiveContainer>
      <div className="pointer-events-none absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="tnum text-[26px] font-semibold leading-none">{center}</div>
          {sub && <div className="mt-1 text-[11.5px] font-medium text-muted">{sub}</div>}
        </div>
      </div>
    </div>
  );
}
export function LegendStats({ items }: { items: { label: string; value: ReactNode; color: string }[] }) {
  return (
    <div className="mt-4 grid grid-cols-3 gap-2">
      {items.map((s) => (
        <div key={s.label} className="rounded-[12px] bg-subtle px-3 py-2">
          <div className="flex items-center gap-1.5 text-[11.5px] font-medium text-muted">
            <span className="h-2 w-2 rounded-full" style={{ background: s.color }} />
            <span className="truncate">{s.label}</span>
          </div>
          <div className="tnum mt-0.5 text-[15px] font-semibold">{s.value}</div>
        </div>
      ))}
    </div>
  );
}

/* 4. Gradient range bar ---------------------------------------------------- */
export function RangeBar({ label, value, unit, min, max, optimal, display }: { label: string; value: number | null | undefined; unit: string; min: number; max: number; optimal: [number, number]; display?: string }) {
  const has = value != null && !Number.isNaN(value);
  const pos = has ? Math.min(100, Math.max(0, ((value! - min) / (max - min)) * 100)) : 0;
  const ok = has && value! >= optimal[0] && value! <= optimal[1];
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] font-semibold">{label}</span>
        <span className="flex items-baseline gap-2">
          <span className="tnum text-[15px] font-semibold">{has ? display ?? value : "—"}</span>
          <span className="text-[11.5px] text-muted">{unit}</span>
          {has && <Chip tone={ok ? "green" : "amber"} icon={ok ? Check : AlertTriangle}>{ok ? "Optimal" : "Suboptimal"}</Chip>}
        </span>
      </div>
      <div className="relative mt-2 h-2.5 rounded-full" style={{ background: "linear-gradient(90deg,#5DC19E,#E9D24B,#F08A5D)" }}>
        {has && <span className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-fg shadow" style={{ left: `${pos}%` }} />}
      </div>
    </div>
  );
}

/* 5. Progress table row ------------------------------------------------------ */
export function ProgressRow({ name, owner, count, pct, color = "var(--secondary)" }: { name: ReactNode; owner?: ReactNode; count?: ReactNode; pct: number; color?: string }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1.5 py-2.5 sm:grid-cols-[1.4fr_1fr_64px_1.4fr]">
      <div className="min-w-0 truncate text-[13.5px] font-semibold">{name}</div>
      <div className="hidden truncate text-[13px] text-muted sm:block">{owner}</div>
      <div className="tnum text-right text-[13px] font-semibold sm:text-left">{count}</div>
      <div className="col-span-2 flex items-center gap-2 sm:col-span-1">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-subtle" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <motion.div initial={{ width: 0 }} animate={{ width: `${pct}%` }} transition={{ duration: 0.5, ease: "easeOut" }} className="h-full rounded-full" style={{ background: color }} />
        </div>
        <span className="tnum w-10 text-right text-[12.5px] font-semibold text-muted">{pct}%</span>
      </div>
    </div>
  );
}

/* 6. Date-strip scheduler ------------------------------------------------------ */
export function DateStrip({ value, onChange, counts, days = 7 }: { value: string; onChange: (d: string) => void; counts?: Record<string, number>; days?: number }) {
  const [anchor, setAnchor] = useState(() => addDays(value, -Math.floor(days / 2)));
  const month = MONTHS[Number(value.slice(5, 7)) - 1];
  const today = todayISO();
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <span className="text-[14px] font-semibold">
          {month} {value.slice(0, 4)}
        </span>
        <div className="flex gap-1">
          <Button variant="secondary" size="sm" className="w-9 px-0" aria-label="Previous days" onClick={() => setAnchor(addDays(anchor, -days))} icon={ChevronLeft} />
          <Button variant="secondary" size="sm" className="w-9 px-0" aria-label="Next days" onClick={() => setAnchor(addDays(anchor, days))} icon={ChevronRight} />
        </div>
      </div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${days}, minmax(0,1fr))` }}>
        {Array.from({ length: days }).map((_, i) => {
          const d = addDays(anchor, i);
          const sel = d === value;
          const n = counts?.[d] ?? 0;
          return (
            <button
              key={d}
              onClick={() => onChange(d)}
              aria-pressed={sel}
              aria-label={`${DOW[weekday(d)]} ${Number(d.slice(8))}${n ? `, ${n} appointments` : ""}`}
              className={cn(
                "flex min-h-[64px] flex-col items-center justify-center gap-0.5 rounded-[14px] border text-center transition-colors",
                sel ? "border-primary bg-primary text-white" : "border-line bg-card hover:border-primary/40",
              )}
            >
              <span className={cn("text-[11px] font-semibold", sel ? "text-white/80" : "text-muted")}>{DOW[weekday(d)]}</span>
              <span className="tnum text-[16px] font-semibold leading-none">{Number(d.slice(8))}</span>
              <span className={cn("h-1.5 w-1.5 rounded-full", n ? (sel ? "bg-white" : "bg-secondary") : "bg-transparent", d === today && !sel && !n && "bg-line")} />
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* 7. AI orb + assistant card ---------------------------------------------------- */
export function Orb({ size = 64 }: { size?: number }) {
  return (
    <span aria-hidden className="relative inline-block animate-orb" style={{ width: size, height: size }}>
      <span className="absolute inset-0 rounded-full blur-md opacity-70" style={{ background: "radial-gradient(circle at 50% 50%, #5DC19E, transparent 70%)" }} />
      <span
        className="absolute inset-0 rounded-full"
        style={{
          background: "radial-gradient(circle at 32% 28%, #ffffff 0%, #C8F3DF 16%, #5DC19E 45%, #07767B 80%, #04514f 100%)",
          boxShadow: "inset -6px -8px 16px rgba(4,60,58,.45), inset 6px 6px 14px rgba(255,255,255,.55), 0 10px 30px rgba(93,193,158,.45)",
        }}
      />
      <span className="absolute left-[22%] top-[16%] h-[22%] w-[30%] rounded-full bg-white/70 blur-[2px]" />
    </span>
  );
}
export function AiCard({ title = "Ask the AI Assistant", prompts, onAsk, className }: { title?: string; prompts: string[]; onAsk: (q: string) => void; className?: string }) {
  const [q, setQ] = useState("");
  return (
    <section className={cn("relative overflow-hidden rounded-card border border-line p-5 md:p-6 fade-up", className)} style={{ background: "linear-gradient(160deg, var(--primary-soft) 0%, var(--card) 70%)" }}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <Chip tone="teal" icon={Sparkles}>AI Assistant</Chip>
          <h3 className="mt-3 max-w-[16ch] text-[18px] font-semibold leading-snug">{title}</h3>
        </div>
        <Orb size={68} />
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        {prompts.map((p) => (
          <button key={p} onClick={() => onAsk(p)} className="min-h-[36px] rounded-full border border-line bg-card/80 px-3 text-[12.5px] font-medium hover:border-primary/50 hover:text-primary">
            {p}
          </button>
        ))}
      </div>
      <form
        className="mt-4 flex items-center gap-2 rounded-full border border-line bg-card p-1.5 pl-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) onAsk(q.trim());
          setQ("");
        }}
      >
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask anything about the clinic…" aria-label="Ask the AI assistant" className="h-9 min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-muted" />
        <button type="button" aria-label="Voice input (coming soon)" className="grid h-9 w-9 place-items-center rounded-full text-muted hover:bg-subtle" title="Voice input — connect a speech API later">
          <Mic className="h-4 w-4" />
        </button>
        <button type="submit" aria-label="Send" className="grid h-9 w-9 place-items-center rounded-full bg-primary text-white hover:bg-primary-hover">
          <SendHorizonal className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
}

/* 8. Insight overlay ----------------------------------------------------------- */
export function InsightOverlay({ title, lines, onShow, onDismiss }: { title: string; lines: ReactNode[]; onShow: () => void; onDismiss: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-[16px] border border-white/30 p-4 text-white"
      style={{ background: "linear-gradient(135deg, rgba(7,118,123,.88), rgba(5,96,95,.82))", backdropFilter: "blur(10px)" }}
    >
      <div className="flex items-start gap-2">
        <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
        <div className="min-w-0">
          <p className="text-[14px] font-semibold">{title}</p>
          <ul className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[12.5px] text-white/90">{lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </div>
      </div>
      <div className="mt-3 flex gap-2">
        <button onClick={onShow} className="h-9 rounded-full bg-white px-3.5 text-[12.5px] font-semibold text-primary hover:bg-white/90">Show insights</button>
        <button onClick={onDismiss} className="h-9 rounded-full border border-white/40 px-3.5 text-[12.5px] font-semibold text-white hover:bg-white/10">Dismiss</button>
      </div>
    </motion.div>
  );
}

/* 9. Workflow stepper (doctor's 6 stages) -------------------------------------- */
const STATE_META: Record<StageState, { text: string; icon: LucideIcon }> = {
  done: { text: "Done", icon: Check },
  progress: { text: "In progress", icon: CircleDot },
  pending: { text: "Pending", icon: Circle },
};
export function WorkflowStepper({ state, patientId, mini = false }: { state: Record<StageKey, StageState>; patientId: string; mini?: boolean }) {
  const nav = useNavigate();
  if (mini) {
    return (
      <ol className="flex items-center" aria-label="Doctor's workflow progress">
        {STAGES.map((s, i) => {
          const st = state[s.key];
          const Icon = STATE_META[st].icon;
          return (
            <li key={s.key} className="flex items-center">
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  nav(`/patients/${patientId}?tab=${s.tab}`);
                }}
                title={`${s.label}: ${STATE_META[st].text}`}
                aria-label={`${s.label}: ${STATE_META[st].text}`}
                className={cn(
                  "grid h-6 w-6 place-items-center rounded-full border",
                  st === "done" && "border-secondary bg-secondary text-[#0b3b2c]",
                  st === "progress" && "border-primary bg-primary-soft text-primary",
                  st === "pending" && "border-line bg-card text-muted",
                )}
              >
                <Icon className="h-3.5 w-3.5" strokeWidth={st === "done" ? 3 : 2} aria-hidden />
              </button>
              {i < STAGES.length - 1 && <span className={cn("h-[2px] w-2.5", st === "done" ? "bg-secondary" : "bg-line")} />}
            </li>
          );
        })}
      </ol>
    );
  }
  return (
    <ol className="flex items-stretch gap-0 overflow-x-auto scrollbar-thin pb-1" aria-label="Doctor's workflow">
      {STAGES.map((s, i) => {
        const st = state[s.key];
        const Icon = STATE_META[st].icon;
        return (
          <li key={s.key} className="flex min-w-[150px] flex-1 items-center">
            <button
              onClick={() => nav(`/patients/${patientId}?tab=${s.tab}`)}
              className={cn(
                "flex w-full items-center gap-2.5 rounded-full border px-2 py-1.5 pr-3 text-left transition-colors",
                st === "done" && "border-secondary/50 bg-up-bg/60 hover:bg-up-bg",
                st === "progress" && "border-primary/50 bg-primary-soft hover:brightness-95",
                st === "pending" && "border-line bg-card hover:bg-subtle",
              )}
            >
              <span
                className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-full",
                  st === "done" && "bg-secondary text-[#0b3b2c]",
                  st === "progress" && "bg-primary text-white",
                  st === "pending" && "border border-dashed border-muted/60 text-muted",
                )}
              >
                <Icon className="h-4 w-4" strokeWidth={st === "done" ? 3 : 2} aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[12.5px] font-semibold leading-tight">{s.label}</span>
                <span className={cn("block text-[11.5px] font-medium", st === "done" ? "text-up" : st === "progress" ? "text-primary" : "text-muted")}>
                  {st === "done" ? "✓ Done" : st === "progress" ? "● In progress" : "○ Pending"}
                </span>
              </span>
            </button>
            {i < STAGES.length - 1 && <span aria-hidden className={cn("mx-1 h-[2px] w-4 shrink-0 rounded", st === "done" ? "bg-secondary" : "bg-line")} />}
          </li>
        );
      })}
    </ol>
  );
}

/* 10. Medical alert badges ------------------------------------------------------- */
export function AlertBadges({ alerts, max, size = "md" }: { alerts: Alert[]; max?: number; size?: "sm" | "md" }) {
  if (!alerts.length) return <span className="text-[12.5px] text-muted">No medical alerts</span>;
  const shown = max ? alerts.slice(0, max) : alerts;
  return (
    <span className="flex flex-wrap gap-1.5">
      {shown.map((a) => (
        <span
          key={a.key}
          title={a.note}
          className={cn(
            "inline-flex min-w-0 max-w-full items-center gap-1 rounded-full font-semibold whitespace-nowrap",
            size === "sm" ? "px-2 py-0.5 text-[11.5px]" : "px-2.5 py-1 text-[12px]",
            a.level === "red" ? "bg-down-bg text-down" : "bg-warn-bg text-warn",
          )}
        >
          <AlertTriangle className={cn("shrink-0", size === "sm" ? "h-3 w-3" : "h-3.5 w-3.5")} aria-hidden />
          <span className={cn("truncate", size === "sm" ? "max-w-[150px]" : "max-w-[260px]")}>{a.label}</span>
        </span>
      ))}
      {max && alerts.length > max && (
        <span className="inline-flex items-center rounded-full bg-subtle px-2 py-0.5 text-[11.5px] font-semibold text-muted" title={alerts.slice(max).map((a) => a.label).join(", ")}>
          +{alerts.length - max}
        </span>
      )}
    </span>
  );
}

/* 11. Integration card ------------------------------------------------------------ */
export function IntegrationCard({ icon: Icon, tint, name, description, enabled, onToggle, onConfigure }: { icon: LucideIcon; tint: string; name: string; description: string; enabled: boolean; onToggle: (v: boolean) => void; onConfigure: () => void }) {
  return (
    <div className="card flex flex-col p-5 fade-up">
      <div className="flex items-start justify-between">
        <span className="grid h-12 w-12 place-items-center rounded-[14px]" style={{ background: tint }}>
          <Icon className="h-6 w-6 text-fg" aria-hidden />
        </span>
        <Toggle checked={enabled} onChange={onToggle} label={`Enable ${name}`} />
      </div>
      <h3 className="mt-4 text-[15.5px] font-semibold">{name}</h3>
      <p className="mt-1 flex-1 text-[13px] leading-relaxed text-muted">{description}</p>
      <div className="mt-4 flex items-center justify-between">
        <Chip tone={enabled ? "green" : "neutral"}>{enabled ? "Connected" : "Off"}</Chip>
        <Button variant="secondary" size="sm" icon={Settings2} onClick={onConfigure}>Configure</Button>
      </div>
    </div>
  );
}

/* 12. Medicine product card ------------------------------------------------------- */
const CAT_TONE: Record<Medicine["category"], "blue" | "lavender" | "rose" | "butter" | "teal" | "green" | "amber"> = {
  Antibiotic: "blue",
  Analgesic: "rose",
  "Anti-inflammatory": "lavender",
  Antiseptic: "amber",
  Mouthwash: "teal",
  Gel: "green",
  Antacid: "butter",
};
const CAT_BG: Record<Medicine["category"], string> = {
  Antibiotic: "var(--kpi-blue)", Analgesic: "var(--kpi-rose)", "Anti-inflammatory": "var(--kpi-lav)", Antiseptic: "var(--warn-bg)", Mouthwash: "var(--primary-soft)", Gel: "var(--up-bg)", Antacid: "var(--kpi-butter)",
};
export function MedicineArt({ form, color }: { form: Medicine["form"]; color: string }) {
  if (form === "Mouthwash" || form === "Syrup")
    return (
      <svg viewBox="0 0 80 80" className="h-20 w-20" aria-hidden>
        <rect x="28" y="8" width="24" height="10" rx="3" fill="#fff" stroke={color} strokeWidth="2" />
        <path d="M24 22h32l4 10v36a6 6 0 0 1-6 6H26a6 6 0 0 1-6-6V32z" fill={color} opacity=".85" />
        <rect x="26" y="40" width="28" height="18" rx="3" fill="#fff" opacity=".9" />
        <rect x="30" y="45" width="20" height="3" rx="1.5" fill={color} />
        <rect x="30" y="51" width="13" height="3" rx="1.5" fill={color} opacity=".6" />
      </svg>
    );
  if (form === "Gel")
    return (
      <svg viewBox="0 0 80 80" className="h-20 w-20" aria-hidden>
        <path d="M14 30 58 22l6 4v28l-6 4-44-8z" fill={color} opacity=".85" />
        <rect x="64" y="30" width="10" height="20" rx="3" fill="#fff" stroke={color} strokeWidth="2" />
        <rect x="24" y="33" width="26" height="14" rx="3" fill="#fff" opacity=".9" />
        <path d="M14 30v20" stroke="#fff" strokeWidth="3" strokeDasharray="2 3" />
      </svg>
    );
  if (form === "Capsule")
    return (
      <svg viewBox="0 0 80 80" className="h-20 w-20" aria-hidden>
        <g transform="rotate(-35 40 40)">
          <rect x="14" y="30" width="52" height="20" rx="10" fill="#fff" stroke={color} strokeWidth="2" />
          <path d="M40 30h16a10 10 0 0 1 0 20H40z" fill={color} />
        </g>
        <g transform="rotate(20 54 62)">
          <rect x="40" y="56" width="30" height="12" rx="6" fill="#fff" stroke={color} strokeWidth="2" />
          <path d="M55 56h9a6 6 0 0 1 0 12h-9z" fill={color} opacity=".7" />
        </g>
      </svg>
    );
  return (
    <svg viewBox="0 0 80 80" className="h-20 w-20" aria-hidden>
      <rect x="8" y="16" width="64" height="44" rx="8" fill="#fff" stroke={color} strokeWidth="2" />
      {[0, 1, 2].map((c) => [0, 1].map((r) => <circle key={`${c}${r}`} cx={24 + c * 16} cy={30 + r * 16} r="6" fill={color} opacity={c === 2 && r === 1 ? 0.25 : 0.85} />))}
    </svg>
  );
}
const CAT_INK: Record<Medicine["category"], string> = {
  Antibiotic: "#5B8DEF", Analgesic: "#F17A9B", "Anti-inflammatory": "#9B7BF7", Antiseptic: "#E9A23B", Mouthwash: "#07767B", Gel: "#5DC19E", Antacid: "#E9B949",
};
export function MedicineCard({ m, onClick, action, warning }: { m: Medicine; onClick?: () => void; action?: ReactNode; warning?: string | null }) {
  return (
    <div className="card flex flex-col overflow-hidden fade-up">
      <button onClick={onClick} className="grid h-32 place-items-center" style={{ background: CAT_BG[m.category] }} aria-label={`${m.name} details`}>
        <MedicineArt form={m.form} color={CAT_INK[m.category]} />
      </button>
      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-center justify-between gap-2">
          <Chip tone={CAT_TONE[m.category]}>{m.category}</Chip>
          <span className="text-[12px] font-medium text-muted">{m.form}</span>
        </div>
        <h3 className="mt-2.5 text-[15px] font-semibold leading-tight">{m.name}</h3>
        <p className="text-[12.5px] text-muted">{m.generic}</p>
        <div className="mt-2 flex items-center justify-between text-[13px]">
          <span className="font-semibold">{m.strength}</span>
          <span className="tnum font-semibold">₹{m.price}</span>
        </div>
        <div className="mt-1 flex items-center justify-between text-[12px] text-muted">
          <span>Default {m.defaultDosage} · {m.defaultDays} days</span>
          {m.stock != null && <span className={cn("font-semibold", m.stock < 40 ? "text-warn" : "text-up")}>{m.stock < 40 ? "Low · " : ""}{m.stock} in stock</span>}
        </div>
        {warning && <p className="mt-2 flex items-start gap-1 rounded-[10px] bg-down-bg px-2 py-1.5 text-[12px] font-semibold text-down"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />{warning}</p>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

/* ---------- Status chips ---------- */
export function ApptStatusChip({ s }: { s: ApptStatus }) {
  const tone = ({ Scheduled: "neutral", Confirmed: "blue", "Checked-in": "lavender", "In Chair": "teal", Completed: "green", "No-show": "red", Cancelled: "red", Rescheduled: "amber" } as const)[s];
  return <Chip tone={tone}>{s}</Chip>;
}
export function InvoiceStatusChip({ s }: { s: InvoiceStatus }) {
  const tone = ({ Unpaid: "red", "Partially Paid": "amber", Paid: "green", Cancelled: "neutral" } as const)[s];
  return <Chip tone={tone}>{s}</Chip>;
}
export function EstimateStatusChip({ s }: { s: EstimateStatus }) {
  const tone = ({ Draft: "neutral", Shared: "blue", Accepted: "green", Declined: "red" } as const)[s];
  return <Chip tone={tone}>{s}</Chip>;
}

export function PatientLine({ name, op, sub }: { name: string; op: string; sub?: ReactNode }) {
  return (
    <span className="flex items-center gap-3 min-w-0">
      <Avatar name={name} size={36} />
      <span className="min-w-0">
        <span className="block truncate text-[13.5px] font-semibold">{name}</span>
        <span className="block truncate text-[12px] text-muted tnum">{op}{sub ? <> · {sub}</> : null}</span>
      </span>
    </span>
  );
}

export function TimeLabel({ t }: { t: string }) {
  return <span className="tnum whitespace-nowrap">{fmtTime(t)}</span>;
}

export function DismissX({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} aria-label="Dismiss" className="grid h-8 w-8 place-items-center rounded-full hover:bg-subtle">
      <X className="h-4 w-4" />
    </button>
  );
}
