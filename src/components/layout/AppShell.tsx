import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  LayoutDashboard, Users, CalendarDays, ClipboardList, ListChecks, Calculator, Pill, Receipt, Sparkles, FlaskConical, BellRing, BarChart3,
  Settings, Plug, LifeBuoy, Search, ChevronRight, Bell, HelpCircle, Moon, Sun, Download, PanelLeftClose, PanelLeftOpen, CheckCircle2, AlertCircle, Info,
  LogOut, UserCog, Box, Command, ShieldCheck, Lock,
  type LucideIcon,
} from "lucide-react";
import { getDb, setSession, toast, useDb, useSession, useToasts, exportBackup } from "@/lib/store";
import { searchPatients, invoiceTotals } from "@/lib/clinic";
import { cn, downloadFile, todayISO, fmtDate, addDays } from "@/lib/utils";
import { Avatar, Button, Chip } from "@/components/ui";
import type { ModuleKey, Role } from "@/lib/types";

export function Logo({ collapsed }: { collapsed?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 rounded-ctl" aria-label="Gowsalya Dental Care — Dashboard">
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-primary text-white">
        <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden>
          <path d="M8 3.5c-2.3 0-3.6 1.8-3.6 4.1 0 2.1.9 3.2 1.4 5 .6 1.9.7 5.4 2.4 5.4 1.4 0 1.5-3 2.3-4.5.4-.8 1.3-.8 1.7 0 .8 1.5.9 4.5 2.3 4.5 1.7 0 1.8-3.5 2.4-5.4.5-1.8 1.4-2.9 1.4-5 0-2.3-1.3-4.1-3.6-4.1-1.5 0-2.4.9-3.4.9S9.5 3.5 8 3.5Z" fill="currentColor" />
          <path d="M9.5 7.5c.8-.6 1.6-.6 2.5 0" stroke="#5DC19E" strokeWidth="1.4" strokeLinecap="round" fill="none" />
        </svg>
      </span>
      {!collapsed && (
        <span className="leading-tight">
          <span className="block text-[15px] font-bold text-fg">Gowsalya</span>
          <span className="block text-[11.5px] font-semibold text-muted">Dental Care</span>
        </span>
      )}
    </Link>
  );
}

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  roles?: Role[];
  module?: ModuleKey;
  badge?: string;
  recommended?: boolean;
}
const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: "Main Menu",
    items: [
      { to: "/", label: "Dashboard", icon: LayoutDashboard },
      { to: "/patients", label: "Patients", icon: Users },
      { to: "/appointments", label: "Appointment Booking", icon: CalendarDays },
    ],
  },
  {
    group: "Doctor's Workflow",
    items: [
      { to: "/case-sheets", label: "Case Sheets", icon: ClipboardList },
      { to: "/treatment-plans", label: "Treatment Plan", icon: ListChecks },
      { to: "/cost-estimation", label: "Cost Estimation", icon: Calculator },
      { to: "/medicine", label: "Medicine (Tablet)", icon: Pill, roles: ["doctor"] },
      { to: "/billing", label: "Bill Generation", icon: Receipt },
    ],
  },
  {
    group: "Clinic",
    items: [
      { to: "/ai", label: "AI Assistant", icon: Sparkles, badge: "New" },
      { to: "/lab", label: "Lab Work", icon: FlaskConical, module: "labWork", recommended: true },
      { to: "/recalls", label: "Recalls", icon: BellRing, module: "recalls", recommended: true },
      { to: "/viewer", label: "3D Tooth Viewer", icon: Box, module: "viewer3d", roles: ["doctor"], recommended: true },
      { to: "/reports", label: "Reports", icon: BarChart3, roles: ["doctor"] },
    ],
  },
];
const OTHERS: NavItem[] = [
  { to: "/settings", label: "Settings", icon: Settings, roles: ["doctor"] },
  { to: "/integrations", label: "Integrations", icon: Plug, roles: ["doctor"] },
  { to: "/support", label: "Support", icon: LifeBuoy },
];

function NavEntry({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === "/"}
      title={collapsed ? item.label : undefined}
      className={({ isActive }) =>
        cn(
          "group flex min-h-[42px] items-center gap-3 rounded-ctl px-3 text-[13.5px] font-semibold transition-colors",
          isActive ? "bg-primary-soft text-primary" : "text-fg/75 hover:bg-subtle hover:text-fg",
          collapsed && "justify-center px-0",
        )
      }
    >
      <item.icon className="h-[19px] w-[19px] shrink-0" aria-hidden />
      {!collapsed && <span className={cn("flex-1 truncate", item.recommended && "font-medium")}>{item.label}</span>}
      {!collapsed && item.badge && <span className="rounded-full px-2 py-0.5 text-[10.5px] font-bold text-white" style={{ background: "linear-gradient(90deg,#7C5CFC,#5B8DEF)" }}>{item.badge}</span>}
      {collapsed && <span className="sr-only">{item.label}</span>}
    </NavLink>
  );
}

function Sidebar({ collapsed, onOpenSearch }: { collapsed: boolean; onOpenSearch: () => void }) {
  const { role } = useSession();
  const modules = useDb((d) => d.settings.modules);
  const visible = (i: NavItem) => (!i.roles || i.roles.includes(role)) && (!i.module || modules[i.module]);
  return (
    <aside
      className={cn(
        "no-print sticky top-3 z-30 m-3 mr-0 hidden h-[calc(100vh-24px)] shrink-0 flex-col rounded-panel border border-line bg-card p-3 md:flex transition-[width] duration-200",
        collapsed ? "w-[76px]" : "w-[240px]",
      )}
      aria-label="Main navigation"
    >
      <div className={cn("px-1 pb-3 pt-1", collapsed && "flex justify-center px-0")}>
        <Logo collapsed={collapsed} />
      </div>
      <button
        onClick={onOpenSearch}
        className={cn("mb-2 flex h-10 items-center gap-2 rounded-ctl border border-line bg-subtle px-3 text-[13px] text-muted hover:border-primary/40", collapsed && "justify-center px-0")}
        aria-label="Search patients (Ctrl+K)"
      >
        <Search className="h-4 w-4" aria-hidden />
        {!collapsed && (
          <>
            <span className="flex-1 text-left">Search OP / name / phone</span>
            <kbd className="rounded-[6px] border border-line bg-card px-1.5 text-[10.5px] font-semibold">⌘K</kbd>
          </>
        )}
      </button>
      <nav className="flex-1 overflow-y-auto scrollbar-thin pr-0.5">
        {NAV.map((g) => {
          const items = g.items.filter(visible);
          if (!items.length) return null;
          return (
            <div key={g.group} className="mt-3">
              {!collapsed ? <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">{g.group}</p> : <div className="mx-3 mb-2 border-t border-line" />}
              <div className="flex flex-col gap-0.5">{items.map((i) => <NavEntry key={i.to} item={i} collapsed={collapsed} />)}</div>
            </div>
          );
        })}
      </nav>
      <div className="mt-2 border-t border-line pt-2">
        {!collapsed && <p className="px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">Others</p>}
        <div className="flex flex-col gap-0.5">{OTHERS.filter(visible).map((i) => <NavEntry key={i.to} item={i} collapsed={collapsed} />)}</div>
      </div>
    </aside>
  );
}

/** Bottom tab bar for phones / narrow iPad portrait */
function MobileNav() {
  const { role } = useSession();
  const items: NavItem[] = [
    { to: "/", label: "Home", icon: LayoutDashboard },
    { to: "/patients", label: "Patients", icon: Users },
    { to: "/appointments", label: "Booking", icon: CalendarDays },
    { to: "/billing", label: "Bills", icon: Receipt },
    role === "doctor" ? { to: "/medicine", label: "Medicine", icon: Pill } : { to: "/support", label: "Help", icon: LifeBuoy },
  ];
  return (
    <nav className="no-print fixed inset-x-3 bottom-3 z-40 flex justify-around rounded-panel border border-line bg-card p-1.5 md:hidden" aria-label="Quick navigation">
      {items.map((i) => (
        <NavLink key={i.to} to={i.to} end={i.to === "/"} className={({ isActive }) => cn("flex min-h-[48px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-ctl text-[11px] font-semibold", isActive ? "bg-primary-soft text-primary" : "text-muted")}>
          <i.icon className="h-5 w-5" aria-hidden />
          {i.label}
        </NavLink>
      ))}
    </nav>
  );
}

function useNotifications() {
  return useDb((d) => {
    const t = todayISO();
    const out: { id: string; text: string; to: string; tone: "red" | "amber" | "teal" }[] = [];
    if (d.settings.modules.labWork)
      d.labOrders.filter((l) => l.status !== "Fitted" && l.dueDate <= addDays(t, 7)).forEach((l) => {
        const p = d.patients.find((x) => x.id === l.patientId);
        out.push({ id: l.id, text: `Lab work due ${fmtDate(l.dueDate)} — ${l.workType} for ${p?.name}`, to: "/lab", tone: l.dueDate < t ? "red" : "amber" });
      });
    if (d.settings.modules.recalls)
      d.recalls.filter((r) => r.status === "Due" && r.dueDate <= addDays(t, 7)).forEach((r) => {
        const p = d.patients.find((x) => x.id === r.patientId);
        out.push({ id: r.id, text: `Recall: ${r.reason} — ${p?.name}`, to: "/recalls", tone: "teal" });
      });
    const unpaid = d.invoices.filter((i) => !i.cancelled && invoiceTotals(i).balance > 0).length;
    if (unpaid) out.push({ id: "unpaid", text: `${unpaid} bills are unpaid or partially paid`, to: "/billing", tone: "red" });
    return out;
  });
}

function Topbar({ onOpenSearch }: { onOpenSearch: () => void }) {
  const s = useSession();
  const nav = useNavigate();
  const notes = useNotifications();
  const [bell, setBell] = useState(false);
  const [menu, setMenu] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const h = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBell(false);
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const switchRole = (role: Role) => {
    setSession({ role, user: role === "doctor" ? "Dr. Gowsalya" : "Reception" });
    toast(role === "doctor" ? "Signed in as Dr. Gowsalya (Doctor / Admin)" : "Signed in as Reception (Receptionist)", "info");
    setMenu(false);
    nav("/");
  };
  return (
    <header className="no-print sticky top-0 z-20 -mx-1 flex flex-wrap items-center gap-2 bg-canvas/85 px-1 py-3 backdrop-blur">
      <Button variant="ghost" size="icon" className="hidden md:inline-flex" aria-label={s.sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"} icon={s.sidebarCollapsed ? PanelLeftOpen : PanelLeftClose} onClick={() => setSession({ sidebarCollapsed: !s.sidebarCollapsed })} />
      <div className="md:hidden"><Logo collapsed /></div>
      <span className="hidden items-center gap-2 rounded-full border border-line bg-card py-1.5 pl-2 pr-3 text-[12.5px] font-semibold lg:inline-flex">
        <span className="relative flex h-2.5 w-2.5"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-secondary opacity-60" /><span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-secondary" /></span>
        Patient records update in real time
        <ChevronRight className="h-3.5 w-3.5 text-muted" aria-hidden />
      </span>
      <div className="ml-auto flex items-center gap-1.5">
        <Button variant="secondary" size="icon" className="md:hidden" aria-label="Search" icon={Search} onClick={onOpenSearch} />
        {s.role === "doctor" && (
          <Button
            variant="secondary"
            icon={Download}
            className="hidden sm:inline-flex"
            onClick={() => {
              downloadFile(`gowsalya-dental-backup-${todayISO()}.json`, exportBackup(), "application/json");
              toast("Data exported (JSON backup)");
            }}
          >
            Export data
          </Button>
        )}
        <div className="relative" ref={bellRef}>
          <Button variant="secondary" size="icon" aria-label={`Notifications (${notes.length})`} aria-expanded={bell} icon={Bell} onClick={() => setBell(!bell)} />
          {notes.length > 0 && <span className="pointer-events-none absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-down ring-2 ring-card" />}
          {bell && (
            <div className="absolute right-0 top-12 z-50 w-[340px] rounded-card border border-line bg-card p-2 fade-up">
              <p className="px-2 py-1.5 text-[13px] font-semibold">Notifications</p>
              {notes.length === 0 && <p className="px-2 py-3 text-[13px] text-muted">You're all caught up.</p>}
              {notes.map((n) => (
                <button key={n.id} onClick={() => { setBell(false); nav(n.to); }} className="flex w-full items-start gap-2 rounded-[10px] px-2 py-2 text-left text-[13px] hover:bg-subtle">
                  <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.tone === "red" ? "bg-down" : n.tone === "amber" ? "bg-warn-line" : "bg-primary")} />
                  {n.text}
                </button>
              ))}
            </div>
          )}
        </div>
        <Button variant="secondary" size="icon" aria-label="Help" icon={HelpCircle} onClick={() => nav("/support")} />
        <button onClick={() => nav("/ai")} className="hidden h-11 items-center gap-2 rounded-full px-4 text-[13.5px] font-semibold text-white sm:inline-flex hover:brightness-110" style={{ background: "linear-gradient(90deg,#7C5CFC,#5B8DEF)" }}>
          <Sparkles className="h-4 w-4" aria-hidden /> AI Assistant
        </button>
        <Button variant="secondary" size="icon" aria-label={s.dark ? "Switch to light mode" : "Switch to dark mode"} icon={s.dark ? Sun : Moon} onClick={() => setSession({ dark: !s.dark })} />
        <div className="relative" ref={menuRef}>
          <button onClick={() => setMenu(!menu)} aria-expanded={menu} aria-label="Account menu" className="flex h-11 items-center gap-2 rounded-full border border-line bg-card pl-1 pr-3 hover:bg-subtle">
            <Avatar name={s.user} size={34} />
            <span className="hidden text-left leading-tight xl:block">
              <span className="block text-[13px] font-semibold">{s.user}</span>
              <span className="block text-[11px] text-muted">{s.role === "doctor" ? "Doctor · Admin" : "Receptionist"}</span>
            </span>
          </button>
          {menu && (
            <div className="absolute right-0 top-12 z-50 w-[270px] rounded-card border border-line bg-card p-2 fade-up">
              <p className="px-2 pb-1 pt-1.5 text-[11px] font-bold uppercase tracking-wider text-muted">Switch user (demo)</p>
              {(["doctor", "receptionist"] as Role[]).map((r) => (
                <button key={r} onClick={() => switchRole(r)} className={cn("flex w-full items-center gap-2.5 rounded-[10px] px-2 py-2 text-left text-[13.5px] hover:bg-subtle", s.role === r && "bg-primary-soft text-primary")}>
                  {r === "doctor" ? <ShieldCheck className="h-4 w-4" /> : <UserCog className="h-4 w-4" />}
                  <span className="flex-1 font-semibold">{r === "doctor" ? "Dr. Gowsalya — Doctor / Admin" : "Reception — Receptionist"}</span>
                </button>
              ))}
              <div className="my-1 border-t border-line" />
              <button onClick={() => { setMenu(false); window.dispatchEvent(new Event("gdc-lock")); }} className="flex w-full items-center gap-2.5 rounded-[10px] px-2 py-2 text-left text-[13.5px] hover:bg-subtle">
                <LogOut className="h-4 w-4" /> Lock screen
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

/* ---------- Ctrl/Cmd+K global search ---------- */
const PAGES = [
  { label: "Dashboard", to: "/" },
  { label: "Patients", to: "/patients" },
  { label: "New Patient (Case Sheet)", to: "/patients/new" },
  { label: "Appointment Booking", to: "/appointments" },
  { label: "Case Sheets", to: "/case-sheets" },
  { label: "Treatment Plan", to: "/treatment-plans" },
  { label: "Cost Estimation", to: "/cost-estimation" },
  { label: "Medicine (Tablet)", to: "/medicine" },
  { label: "Bill Generation", to: "/billing" },
  { label: "Reports", to: "/reports" },
  { label: "Settings", to: "/settings" },
];
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);
  const nav = useNavigate();
  const db = useDb((d) => d);
  const results = useMemo(() => {
    const ps = searchPatients(db, q).map((p) => ({ key: p.id, label: p.name, sub: `${p.opNumber} · ${p.phone}`, to: `/patients/${p.id}`, patient: true }));
    const pages = PAGES.filter((p) => q && p.label.toLowerCase().includes(q.toLowerCase())).map((p) => ({ key: p.to, label: p.label, sub: "Go to page", to: p.to, patient: false }));
    return [...ps, ...pages];
  }, [q, db]);
  useEffect(() => {
    if (open) {
      setQ("");
      setIdx(0);
    }
  }, [open]);
  if (!open) return null;
  const go = (to: string) => {
    nav(to);
    onClose();
  };
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-start justify-center bg-black/30 p-4 pt-[12vh] backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label="Global search" className="w-full max-w-[600px] overflow-hidden rounded-panel border border-line bg-card fade-up">
        <div className="flex items-center gap-3 border-b border-line px-5">
          <Search className="h-5 w-5 text-muted" aria-hidden />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "Escape") onClose();
              if (e.key === "ArrowDown") { e.preventDefault(); setIdx((i) => Math.min(results.length - 1, i + 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
              if (e.key === "Enter" && results[idx]) go(results[idx].to);
            }}
            placeholder="Search by OP Number, name or phone…"
            aria-label="Search by OP Number, name or phone"
            className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
          />
          <kbd className="rounded-[6px] border border-line px-1.5 text-[11px] font-semibold text-muted">Esc</kbd>
        </div>
        <ul className="max-h-[50vh] overflow-y-auto p-2" role="listbox">
          {!q && <li className="px-3 py-6 text-center text-[13px] text-muted">Try “GDC-{todayISO().slice(0, 4)}-00042”, “Lakshmi” or “98765”.</li>}
          {q && results.length === 0 && <li className="px-3 py-6 text-center text-[13px] text-muted">No patient matches “{q}”. <Link to="/patients/new" onClick={onClose} className="font-semibold text-primary underline">Register a new patient</Link></li>}
          {results.map((r, i) => (
            <li key={r.key} role="option" aria-selected={i === idx}>
              <button onMouseEnter={() => setIdx(i)} onClick={() => go(r.to)} className={cn("flex w-full items-center gap-3 rounded-[12px] px-3 py-2.5 text-left", i === idx && "bg-primary-soft")}>
                {r.patient ? <Avatar name={r.label} size={34} /> : <span className="grid h-[34px] w-[34px] place-items-center rounded-full bg-subtle"><Command className="h-4 w-4 text-muted" /></span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{r.label}</span>
                  <span className="block truncate text-[12px] text-muted tnum">{r.sub}</span>
                </span>
                <ChevronRight className="h-4 w-4 text-muted" />
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>,
    document.body,
  );
}

function Toaster() {
  const ts = useToasts();
  return createPortal(
    <div className="no-print fixed bottom-24 right-4 z-[70] flex flex-col gap-2 md:bottom-5" aria-live="polite">
      <AnimatePresence>
        {ts.map((t) => (
          <motion.div key={t.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }} className="flex max-w-[380px] items-center gap-2.5 rounded-[14px] border border-line bg-card px-4 py-3 text-[13.5px] font-semibold shadow-[0_10px_30px_rgba(0,0,0,.08)]">
            {t.kind === "success" ? <CheckCircle2 className="h-5 w-5 text-up" /> : t.kind === "error" ? <AlertCircle className="h-5 w-5 text-down" /> : <Info className="h-5 w-5 text-primary" />}
            {t.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}

/** Session timeout: lock after inactivity (configurable in Settings). */
function SessionLock() {
  const s = useSession();
  const minutes = useDb((d) => d.settings.sessionTimeoutMin);
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    let timer: number;
    const reset = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setLocked(true), Math.max(1, minutes) * 60_000);
    };
    const lock = () => setLocked(true);
    const evs = ["mousemove", "keydown", "pointerdown", "scroll"];
    evs.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    window.addEventListener("gdc-lock", lock);
    reset();
    return () => {
      window.clearTimeout(timer);
      evs.forEach((e) => window.removeEventListener(e, reset));
      window.removeEventListener("gdc-lock", lock);
    };
  }, [minutes]);
  if (!locked) return null;
  return createPortal(
    <div className="fixed inset-0 z-[80] grid place-items-center bg-canvas/80 p-4 backdrop-blur-md">
      <div className="card w-full max-w-sm p-7 text-center fade-up" role="dialog" aria-modal="true" aria-label="Session locked">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-primary-soft text-primary"><Lock className="h-6 w-6" /></span>
        <h2 className="mt-4 text-[18px] font-semibold">Session locked</h2>
        <p className="mt-1 text-[13.5px] text-muted">Patient records are hidden after {minutes} minutes of inactivity.</p>
        <Button className="mt-5 w-full" autoFocus onClick={() => setLocked(false)}>Continue as {s.user}</Button>
      </div>
    </div>,
    document.body,
  );
}

export function AppShell() {
  const s = useSession();
  const [search, setSearch] = useState(false);
  const loc = useLocation();
  useEffect(() => {
    document.documentElement.classList.toggle("dark", s.dark);
  }, [s.dark]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [loc.pathname]);
  // iPad (768–1023px): sidebar collapses to icons automatically
  const [narrow, setNarrow] = useState(() => window.innerWidth < 1100);
  useEffect(() => {
    const h = () => setNarrow(window.innerWidth < 1100);
    window.addEventListener("resize", h);
    return () => window.removeEventListener("resize", h);
  }, []);
  const collapsed = s.sidebarCollapsed || narrow;
  return (
    <div className="flex min-h-screen">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[90] focus:rounded-ctl focus:bg-primary focus:px-4 focus:py-2 focus:text-white">Skip to content</a>
      <Sidebar collapsed={collapsed} onOpenSearch={() => setSearch(true)} />
      <div className="min-w-0 flex-1 px-3 pb-28 md:px-5 md:pb-8">
        <Topbar onOpenSearch={() => setSearch(true)} />
        {s.role === "receptionist" && (
          <div className="mb-3 flex items-center gap-2 rounded-ctl border border-line bg-warn-bg px-4 py-2 text-[13px] font-semibold text-warn">
            <UserCog className="h-4 w-4" /> Receptionist view — clinical notes, diagnosis and medical history details are hidden.
          </div>
        )}
        <main id="main">
          <Outlet />
        </main>
      </div>
      <MobileNav />
      <CommandPalette open={search} onClose={() => setSearch(false)} />
      <Toaster />
      <SessionLock />
    </div>
  );
}

/* ---------- Page header ---------- */
export function PageHeader({ crumbs, title, subtitle, actions }: { crumbs?: { label: string; to?: string }[]; title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-4 fade-up">
      <div className="min-w-0">
        {crumbs && (
          <nav aria-label="Breadcrumb" className="mb-1.5 flex flex-wrap items-center gap-1 text-[13px] font-medium text-muted">
            {crumbs.map((c, i) => (
              <span key={i} className="flex items-center gap-1">
                {i > 0 && <ChevronRight className="h-3.5 w-3.5" aria-hidden />}
                {c.to ? <Link to={c.to} className="hover:text-primary">{c.label}</Link> : <span className="text-fg">{c.label}</span>}
              </span>
            ))}
          </nav>
        )}
        <h1 className="text-[26px] font-semibold leading-[34px] tracking-[-0.01em] md:text-[28px] md:leading-[36px]">{title}</h1>
        {subtitle && <p className="mt-1 text-[14px] text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/** Blocks pages a role may not open. */
export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { role } = useSession();
  if (!roles.includes(role))
    return (
      <div className="card mx-auto mt-10 max-w-md p-8 text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-warn-bg text-warn"><Lock className="h-6 w-6" /></span>
        <h1 className="mt-4 text-[18px] font-semibold">Doctor access only</h1>
        <p className="mt-1 text-[13.5px] text-muted">This screen contains clinical or financial settings that the receptionist role cannot open.</p>
        <Link to="/" className="mt-5 inline-flex"><Button variant="secondary">Back to Dashboard</Button></Link>
      </div>
    );
  return <>{children}</>;
}

export function ModuleOff({ name }: { name: string }) {
  return (
    <div className="card mx-auto mt-10 max-w-md p-8 text-center">
      <Chip tone="neutral">Module off</Chip>
      <h1 className="mt-3 text-[18px] font-semibold">{name} is turned off</h1>
      <p className="mt-1 text-[13.5px] text-muted">Turn it on in Settings → Modules.</p>
      <Link to="/settings?tab=modules" className="mt-5 inline-flex"><Button variant="secondary">Open Settings</Button></Link>
    </div>
  );
}

export { getDb };
