import { forwardRef, useEffect, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { X, Loader2, type LucideIcon } from "lucide-react";
import { avatarColors, cn, initials } from "@/lib/utils";

/* ---------- Button ---------- */
type Variant = "primary" | "secondary" | "ghost" | "danger" | "soft";
type Size = "sm" | "md" | "lg" | "icon";
export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: LucideIcon;
  loading?: boolean;
}
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button({ variant = "primary", size = "md", icon: Icon, loading, className, children, ...rest }, ref) {
  return (
    <button
      ref={ref}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-ctl font-semibold whitespace-nowrap transition-colors duration-200 ease-out disabled:opacity-50 disabled:pointer-events-none select-none",
        size === "sm" && "h-9 px-3 text-[13px]",
        size === "md" && "h-11 px-4 text-[14px]",
        size === "lg" && "h-12 px-5 text-[15px]",
        size === "icon" && "h-11 w-11 text-[14px]",
        variant === "primary" && "bg-primary text-white hover:bg-primary-hover",
        variant === "secondary" && "bg-card text-fg border border-line hover:bg-subtle",
        variant === "ghost" && "text-fg hover:bg-subtle",
        variant === "soft" && "bg-primary-soft text-primary hover:brightness-95",
        variant === "danger" && "bg-down text-white hover:brightness-95",
        className,
      )}
      {...rest}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : Icon ? <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden /> : null}
      {children}
    </button>
  );
});

/* ---------- Card ---------- */
export function Card({ className, children, delay = 0, as: As = "section", ...rest }: { className?: string; children: ReactNode; delay?: number; as?: "section" | "div" } & React.HTMLAttributes<HTMLElement>) {
  return (
    <As className={cn("card p-5 md:p-6 fade-up", className)} style={{ animationDelay: `${delay}ms` }} {...rest}>
      {children}
    </As>
  );
}
export function CardHeader({ title, subtitle, icon: Icon, action, className }: { title: ReactNode; subtitle?: ReactNode; icon?: LucideIcon; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("mb-4 flex items-start justify-between gap-3", className)}>
      <div className="flex items-center gap-3 min-w-0">
        {Icon && (
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-primary-soft text-primary">
            <Icon className="h-[18px] w-[18px]" aria-hidden />
          </span>
        )}
        <div className="min-w-0">
          <h3 className="text-[16px] font-semibold leading-tight text-fg truncate">{title}</h3>
          {subtitle && <p className="mt-0.5 text-[12.5px] text-muted">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="flex shrink-0 items-center gap-2">{action}</div>}
    </div>
  );
}

/* ---------- Chips & badges ---------- */
type Tone = "neutral" | "teal" | "green" | "red" | "amber" | "blue" | "lavender" | "rose" | "butter";
const toneCls: Record<Tone, string> = {
  neutral: "bg-subtle text-fg border-line",
  teal: "bg-primary-soft text-primary border-transparent",
  green: "bg-up-bg text-up border-transparent",
  red: "bg-down-bg text-down border-transparent",
  amber: "bg-warn-bg text-warn border-transparent",
  blue: "bg-kpi-blue text-[#2F5FC4] dark:text-[#8db0f5] border-transparent",
  lavender: "bg-kpi-lav text-[#6A4BD6] dark:text-[#b9a3fa] border-transparent",
  rose: "bg-kpi-rose text-[#C2456A] dark:text-[#f19ab3] border-transparent",
  butter: "bg-kpi-butter text-[#8A5D00] dark:text-[#e9c46a] border-transparent",
};
export function Chip({ tone = "neutral", icon: Icon, children, className, title }: { tone?: Tone; icon?: LucideIcon; children: ReactNode; className?: string; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-[3px] text-[12px] font-semibold leading-5 whitespace-nowrap", toneCls[tone], className)}>
      {Icon && <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />}
      {children}
    </span>
  );
}

/* ---------- Avatar ---------- */
export function Avatar({ name, size = 40, className }: { name: string; size?: number; className?: string }) {
  const c = avatarColors(name);
  return (
    <span
      aria-hidden
      className={cn("grid shrink-0 place-items-center rounded-full font-semibold", className)}
      style={{ width: size, height: size, background: c.bg, color: c.fg, fontSize: size * 0.36 }}
    >
      {initials(name)}
    </span>
  );
}

/* ---------- Form fields ---------- */
export function Field({ label, hint, error, required, children, className, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: string; required?: boolean; children: ReactNode; className?: string; htmlFor?: string }) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="label">
        {label}
        {required && <span className="text-down"> *</span>}
      </label>
      {children}
      {error ? <p className="text-[12px] font-medium text-down" role="alert">{error}</p> : hint ? <p className="text-[12px] text-muted">{hint}</p> : null}
    </div>
  );
}
export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...rest }, ref) {
  return <input ref={ref} className={cn("input", className)} {...rest} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...rest }, ref) {
  return <textarea ref={ref} className={cn("input", className)} {...rest} />;
});
export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & { options: (string | { value: string; label: string })[]; placeholder?: string }>(function Select(
  { className, options, placeholder, ...rest },
  ref,
) {
  return (
    <select ref={ref} className={cn("input appearance-none bg-[length:16px] bg-[right_12px_center] bg-no-repeat pr-9", className)} style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%237A827F' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }} {...rest}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => (typeof o === "string" ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
    </select>
  );
});

/* ---------- Toggle switch ---------- */
export function Toggle({ checked, onChange, label, disabled, id }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; id?: string }) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn("relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50", checked ? "bg-primary" : "bg-line")}
    >
      <span className={cn("inline-block h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200", checked ? "translate-x-6" : "translate-x-1")} />
    </button>
  );
}

/** Yes / No segmented control (used in Past Medical History) */
export function YesNo({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-ctl border border-line bg-subtle p-1">
      {[
        { v: false, t: "No" },
        { v: true, t: "Yes" },
      ].map((o) => (
        <button
          key={o.t}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            "h-9 min-w-[56px] rounded-[9px] px-3 text-[13px] font-semibold transition-colors",
            value === o.v ? (o.v ? "bg-down text-white" : "bg-card text-fg border border-line") : "text-muted hover:text-fg",
          )}
        >
          {o.t}
        </button>
      ))}
    </div>
  );
}

/** Segmented control */
export function Segmented<T extends string>({ value, onChange, options, label, size = "md" }: { value: T; onChange: (v: T) => void; options: (T | { value: T; label: ReactNode })[]; label: string; size?: "sm" | "md" }) {
  return (
    <div role="tablist" aria-label={label} className="inline-flex rounded-ctl border border-line bg-subtle p-1">
      {options.map((o) => {
        const v = typeof o === "string" ? o : o.value;
        const l = typeof o === "string" ? o : o.label;
        return (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={value === v}
            onClick={() => onChange(v)}
            className={cn(
              "rounded-[9px] px-3 font-semibold transition-colors whitespace-nowrap",
              size === "sm" ? "h-8 text-[12.5px]" : "h-9 text-[13px]",
              value === v ? "bg-card text-primary shadow-[0_1px_0_var(--border)] border border-line" : "text-muted hover:text-fg",
            )}
          >
            {l}
          </button>
        );
      })}
    </div>
  );
}

/** Multi-select chip picker (dropdowns/chips over typing) */
export function ChipPicker({ options, value, onChange, label, single }: { options: string[]; value: string[]; onChange: (v: string[]) => void; label: string; single?: boolean }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o);
        return (
          <button
            key={o}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(single ? (on ? [] : [o]) : on ? value.filter((x) => x !== o) : [...value, o])}
            className={cn(
              "min-h-[36px] rounded-full border px-3.5 text-[13px] font-medium transition-colors",
              on ? "border-primary bg-primary-soft text-primary" : "border-line bg-card text-fg hover:border-primary/40",
            )}
          >
            {o}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Tabs ---------- */
export function Tabs<T extends string>({ tabs, value, onChange, className }: { tabs: { value: T; label: string; icon?: LucideIcon; hidden?: boolean }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div role="tablist" className={cn("flex gap-1 overflow-x-auto scrollbar-thin border-b border-line", className)}>
      {tabs
        .filter((t) => !t.hidden)
        .map((t) => (
          <button
            key={t.value}
            role="tab"
            aria-selected={value === t.value}
            onClick={() => onChange(t.value)}
            className={cn(
              "relative flex h-11 shrink-0 items-center gap-2 px-3.5 text-[13.5px] font-semibold transition-colors",
              value === t.value ? "text-primary" : "text-muted hover:text-fg",
            )}
          >
            {t.icon && <t.icon className="h-4 w-4" aria-hidden />}
            {t.label}
            {value === t.value && <motion.span layoutId="tab-underline" className="absolute inset-x-2 -bottom-px h-[3px] rounded-full bg-primary" />}
          </button>
        ))}
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({ open, onClose, title, subtitle, children, footer, width = 640 }: { open: boolean; onClose: () => void; title: ReactNode; subtitle?: ReactNode; children: ReactNode; footer?: ReactNode; width?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    setTimeout(() => ref.current?.querySelector<HTMLElement>("input,select,textarea,button:not([data-close])")?.focus(), 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      prev?.focus?.();
    };
  }, [open, onClose]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/30 p-0 sm:items-center sm:p-4 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === "string" ? title : undefined}
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="flex max-h-[92vh] w-full flex-col rounded-t-panel bg-card sm:rounded-panel border border-line"
        style={{ maxWidth: width }}
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-6 py-4">
          <div>
            <h2 className="text-[18px] font-semibold">{title}</h2>
            {subtitle && <p className="mt-0.5 text-[13px] text-muted">{subtitle}</p>}
          </div>
          <Button data-close variant="ghost" size="icon" aria-label="Close" onClick={onClose} icon={X} className="-mr-2 -mt-1" />
        </div>
        <div className="overflow-y-auto scrollbar-thin px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</div>}
      </motion.div>
    </div>,
    document.body,
  );
}

/* ---------- Empty state / skeleton ---------- */
export function EmptyState({ icon: Icon, title, text, action }: { icon: LucideIcon; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-line bg-subtle/60 px-6 py-10 text-center">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-primary-soft text-primary">
        <Icon className="h-6 w-6" aria-hidden />
      </span>
      <div>
        <p className="text-[15px] font-semibold">{title}</p>
        {text && <p className="mt-1 text-[13px] text-muted">{text}</p>}
      </div>
      {action}
    </div>
  );
}
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded-[12px]", className)} aria-hidden />;
}

/* ---------- Key / value ---------- */
export function KV({ k, v, className }: { k: ReactNode; v: ReactNode; className?: string }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-[12px] font-medium text-muted">{k}</dt>
      <dd className="mt-0.5 text-[14px] font-semibold text-fg break-words">{v || <span className="text-muted font-normal">—</span>}</dd>
    </div>
  );
}

/* ---------- Simple table ---------- */
export function Table({ head, children, className }: { head: ReactNode[]; children: ReactNode; className?: string }) {
  return (
    <div className={cn("overflow-x-auto scrollbar-thin", className)}>
      <table className="w-full min-w-[640px] border-separate border-spacing-0 text-left text-[13.5px]">
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" className="sticky top-0 border-b border-line bg-card px-3 py-2.5 text-[12px] font-semibold uppercase tracking-wide text-muted first:pl-0 last:pr-0">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr>td]:border-b [&>tr>td]:border-line [&>tr>td]:px-3 [&>tr>td]:py-3 [&>tr>td:first-child]:pl-0 [&>tr>td:last-child]:pr-0 [&>tr:last-child>td]:border-b-0">
          {children}
        </tbody>
      </table>
    </div>
  );
}
