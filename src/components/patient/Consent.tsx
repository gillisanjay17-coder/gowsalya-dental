import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Eraser, FileSignature, PenLine, Printer, Upload } from "lucide-react";
import { mutate, toast, useDb } from "@/lib/store";
import { Button, Chip, EmptyState, Field, Input, Modal, Select } from "@/components/ui";
import { fmtDateTime, uid } from "@/lib/utils";

export function SignaturePad({ onChange }: { onChange: (dataUrl: string) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const [empty, setEmpty] = useState(true);
  useEffect(() => {
    const c = ref.current!;
    const ratio = window.devicePixelRatio || 1;
    c.width = c.offsetWidth * ratio;
    c.height = c.offsetHeight * ratio;
    const ctx = c.getContext("2d")!;
    ctx.scale(ratio, ratio);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "#1f2937";
  }, []);
  const pos = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  return (
    <div>
      <canvas
        ref={ref}
        aria-label="Signature pad — sign with finger, stylus or mouse"
        className="h-40 w-full touch-none rounded-[14px] border-2 border-dashed border-line bg-white"
        onPointerDown={(e) => {
          drawing.current = true;
          const ctx = ref.current!.getContext("2d")!;
          const p = pos(e);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          (e.target as HTMLElement).setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          const ctx = ref.current!.getContext("2d")!;
          const p = pos(e);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          setEmpty(false);
        }}
        onPointerUp={() => {
          drawing.current = false;
          onChange(ref.current!.toDataURL("image/png"));
        }}
      />
      <div className="mt-2 flex items-center justify-between text-[12px] text-muted">
        <span>{empty ? "Sign above (finger or Apple Pencil on iPad)" : "Signed"}</span>
        <button
          type="button"
          className="inline-flex items-center gap-1 font-semibold text-primary"
          onClick={() => {
            const c = ref.current!;
            c.getContext("2d")!.clearRect(0, 0, c.width, c.height);
            setEmpty(true);
            onChange("");
          }}
        >
          <Eraser className="h-3.5 w-3.5" /> Clear
        </button>
      </div>
    </div>
  );
}

export function ConsentModal({ open, onClose, patientId, templateName, extra }: { open: boolean; onClose: () => void; patientId: string; templateName?: string; extra?: string }) {
  const templates = useDb((d) => d.consentTemplates);
  const patient = useDb((d) => d.patients.find((p) => p.id === patientId));
  const [tid, setTid] = useState("");
  const [sig, setSig] = useState("");
  const [witness, setWitness] = useState("");
  const [mode, setMode] = useState<"sign" | "scan">("sign");
  useEffect(() => {
    if (open) {
      setTid(templates.find((t) => t.name === templateName)?.id || templates[0]?.id || "");
      setSig("");
      setWitness("");
    }
  }, [open, templateName, templates]);
  const t = templates.find((x) => x.id === tid);
  const save = () => {
    if (!t || !sig) return;
    mutate(
      (d) => {
        const now = new Date().toISOString();
        d.consents.push({ id: uid(), createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, patientId, templateId: t.id, title: `${t.name} consent${extra ? ` — ${extra}` : ""}`, body: t.body, signedAt: now, signature: sig, witness });
      },
      { action: "create", entity: "Consent", detail: `${t.name} consent signed${extra ? ` (${extra})` : ""}`, patientId },
    );
    toast("Consent signed and stored on the patient file");
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="Procedure consent" subtitle={patient ? `${patient.name} · ${patient.opNumber}` : ""} width={720} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button icon={FileSignature} disabled={!sig} onClick={save}>Save signed consent</Button></>}>
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Template"><Select value={tid} onChange={(e) => setTid(e.target.value)} options={templates.map((x) => ({ value: x.id, label: x.name }))} /></Field>
          <Field label="Procedure / tooth"><Input value={extra || ""} readOnly placeholder="—" /></Field>
        </div>
        <p className="rounded-[14px] bg-subtle p-4 text-[13.5px] leading-relaxed">{t?.body}</p>
        <div className="flex gap-2">
          <Button size="sm" variant={mode === "sign" ? "soft" : "secondary"} icon={PenLine} onClick={() => setMode("sign")}>Sign on iPad</Button>
          <Button size="sm" variant={mode === "scan" ? "soft" : "secondary"} icon={Upload} onClick={() => setMode("scan")}>Upload signed scan</Button>
        </div>
        {mode === "sign" ? (
          <Field label="Patient / guardian signature" required><SignaturePad onChange={setSig} /></Field>
        ) : (
          <Field label="Signed consent scan (image)" required>
            <input
              type="file"
              accept="image/*"
              className="text-[13px]"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const r = new FileReader();
                r.onload = () => setSig(String(r.result));
                r.readAsDataURL(f);
              }}
            />
          </Field>
        )}
        <Field label="Witness (staff name)"><Input value={witness} onChange={(e) => setWitness(e.target.value)} placeholder="e.g. Reception — Priya" /></Field>
      </div>
    </Modal>
  );
}

export function ConsentPanel({ patientId }: { patientId: string }) {
  const consents = useDb((d) => d.consents.filter((c) => c.patientId === patientId && !c.deletedAt));
  const [open, setOpen] = useState(false);
  return (
    <div>
      <div className="mb-3 flex justify-end"><Button icon={FileSignature} onClick={() => setOpen(true)}>New consent</Button></div>
      {!consents.length ? (
        <EmptyState icon={FileSignature} title="No signed consent forms" text="Extraction, RCT, Implant and Surgery templates can be signed on the iPad." action={<Button size="sm" onClick={() => setOpen(true)}>Sign a consent</Button>} />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {consents.map((c) => (
            <li key={c.id} className="flex gap-4 rounded-[16px] border border-line p-4">
              <img src={c.signature} alt="Signature" className="h-16 w-28 rounded-[10px] border border-line bg-white object-contain" />
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold">{c.title}</p>
                <p className="text-[12.5px] text-muted">Signed {fmtDateTime(c.signedAt)}{c.witness ? ` · Witness: ${c.witness}` : ""}</p>
                <div className="mt-2 flex gap-2">
                  <Chip tone="green">Signed</Chip>
                  <Link to={`/print/consent/${c.id}`} target="_blank" className="text-[12.5px] font-semibold text-primary underline"><Printer className="mr-1 inline h-3.5 w-3.5" />Print</Link>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ConsentModal open={open} onClose={() => setOpen(false)} patientId={patientId} />
    </div>
  );
}
