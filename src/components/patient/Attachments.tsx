import { useRef, useState } from "react";
import { FileImage, Upload, Trash2, Columns2, X } from "lucide-react";
import { mutate, toast, useDb } from "@/lib/store";
import type { Attachment } from "@/lib/types";
import { Button, Chip, EmptyState, Field, Input, Modal, Select } from "@/components/ui";
import { fmtDate, todayISO, uid } from "@/lib/utils";

const MAX_BYTES = 1.5 * 1024 * 1024;

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = rej;
    r.readAsDataURL(file);
  });
}

/** Downscale large photos so they fit in local storage (Supabase Storage keeps originals in production). */
async function compress(dataUrl: string, type: string): Promise<string> {
  if (!type.startsWith("image/")) return dataUrl;
  const img = new Image();
  img.src = dataUrl;
  await img.decode();
  const scale = Math.min(1, 1400 / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * scale);
  c.height = Math.round(img.height * scale);
  c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}

export function AttachmentsPanel({ patientId, compact }: { patientId: string; compact?: boolean }) {
  const files = useDb((d) => d.attachments.filter((a) => a.patientId === patientId && !a.deletedAt));
  const input = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<{ name: string; dataUrl: string } | null>(null);
  const [meta, setMeta] = useState<{ kind: Attachment["kind"]; tooth: string; date: string; tag: Attachment["tag"] }>({ kind: "IOPA", tooth: "", date: todayISO(), tag: "" });
  const [view, setView] = useState<Attachment | null>(null);
  const [compare, setCompare] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(false);

  const onPick = async (f?: File) => {
    if (!f) return;
    let dataUrl = await readAsDataUrl(f);
    dataUrl = await compress(dataUrl, f.type);
    if (dataUrl.length * 0.75 > MAX_BYTES) {
      toast("File is too large for offline mode (max 1.5 MB). Use Supabase Storage in production.", "error");
      return;
    }
    setPending({ name: f.name, dataUrl });
  };
  const save = () => {
    if (!pending) return;
    mutate(
      (d) => {
        const now = new Date().toISOString();
        d.attachments.push({ id: uid(), createdAt: now, updatedAt: now, createdBy: "", deletedAt: null, patientId, name: pending.name, kind: meta.kind, tooth: meta.tooth ? Number(meta.tooth) : null, date: meta.date, tag: meta.tag, dataUrl: pending.dataUrl });
      },
      { action: "create", entity: "Attachment", detail: `${meta.kind} uploaded${meta.tooth ? ` (tooth ${meta.tooth})` : ""}`, patientId },
    );
    toast("File saved to the patient record");
    setPending(null);
  };
  const remove = (a: Attachment) =>
    mutate((d) => {
      const x = d.attachments.find((y) => y.id === a.id);
      if (x) x.deletedAt = new Date().toISOString();
    }, { action: "delete", entity: "Attachment", detail: `${a.kind} ${a.name} removed`, patientId });

  const pair = compare.map((id) => files.find((f) => f.id === id)).filter(Boolean) as Attachment[];

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <input ref={input} type="file" accept="image/*,application/pdf" className="hidden" onChange={(e) => { onPick(e.target.files?.[0]); e.target.value = ""; }} />
        <Button variant="secondary" icon={Upload} onClick={() => input.current?.click()}>Upload X-ray / photo</Button>
        <Button variant="secondary" icon={Columns2} disabled={pair.length !== 2} onClick={() => setShowCompare(true)}>Compare before / after ({compare.length}/2)</Button>
      </div>
      {!files.length ? (
        <EmptyState icon={FileImage} title="No X-rays or photos yet" text="Upload IOPA, OPG, CBCT or clinical photos and tag them with tooth and date." action={<Button size="sm" icon={Upload} onClick={() => input.current?.click()}>Upload</Button>} />
      ) : (
        <div className={compact ? "grid grid-cols-2 gap-3 sm:grid-cols-3" : "grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4"}>
          {files.map((f) => (
            <div key={f.id} className="overflow-hidden rounded-[14px] border border-line">
              <button className="block aspect-[4/3] w-full bg-subtle" onClick={() => setView(f)} aria-label={`View ${f.name}`}>
                {f.dataUrl.startsWith("data:image") ? <img src={f.dataUrl} alt={`${f.kind} ${f.tooth ?? ""}`} className="h-full w-full object-cover" /> : <FileImage className="mx-auto h-10 w-10 text-muted" />}
              </button>
              <div className="flex items-center justify-between gap-1 p-2.5">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1">
                    <Chip tone="teal">{f.kind}</Chip>
                    {f.tooth && <Chip>#{f.tooth}</Chip>}
                    {f.tag && <Chip tone={f.tag === "Before" ? "amber" : "green"}>{f.tag}</Chip>}
                  </div>
                  <p className="mt-1 text-[12px] text-muted">{fmtDate(f.date)}</p>
                </div>
                <div className="flex flex-col gap-1">
                  <label className="flex h-8 items-center gap-1 text-[11.5px] font-semibold text-muted">
                    <input type="checkbox" checked={compare.includes(f.id)} onChange={(e) => setCompare((c) => (e.target.checked ? [...c, f.id].slice(-2) : c.filter((x) => x !== f.id)))} />
                    Compare
                  </label>
                  <button aria-label="Remove file" onClick={() => remove(f)} className="grid h-8 w-8 place-items-center rounded-full text-muted hover:bg-down-bg hover:text-down"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!pending} onClose={() => setPending(null)} title="Tag this file" subtitle={pending?.name} footer={<><Button variant="secondary" onClick={() => setPending(null)}>Cancel</Button><Button onClick={save}>Save file</Button></>}>
        {pending?.dataUrl.startsWith("data:image") && <img src={pending.dataUrl} alt="" className="mb-4 max-h-56 w-full rounded-[12px] object-contain bg-subtle" />}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type"><Select value={meta.kind} onChange={(e) => setMeta({ ...meta, kind: e.target.value as Attachment["kind"] })} options={["IOPA", "OPG", "CBCT", "Photo", "Lab report", "Other"]} /></Field>
          <Field label="Tooth number (FDI)"><Input inputMode="numeric" value={meta.tooth} onChange={(e) => setMeta({ ...meta, tooth: e.target.value.replace(/\D/g, "").slice(0, 2) })} placeholder="e.g. 46" /></Field>
          <Field label="Date"><Input type="date" value={meta.date} onChange={(e) => setMeta({ ...meta, date: e.target.value })} /></Field>
          <Field label="Before / After"><Select value={meta.tag} onChange={(e) => setMeta({ ...meta, tag: e.target.value as Attachment["tag"] })} options={[{ value: "", label: "—" }, "Before", "After"]} /></Field>
        </div>
      </Modal>

      <Modal open={!!view} onClose={() => setView(null)} title={view ? `${view.kind}${view.tooth ? ` · Tooth ${view.tooth}` : ""}` : ""} subtitle={view ? fmtDate(view.date) : ""} width={900}>
        {view && (view.dataUrl.startsWith("data:image") ? <img src={view.dataUrl} alt={view.name} className="w-full rounded-[12px]" /> : <a className="font-semibold text-primary underline" href={view.dataUrl} download={view.name}>Download {view.name}</a>)}
      </Modal>

      <Modal open={showCompare} onClose={() => setShowCompare(false)} title="Before / after comparison" width={1000}>
        <div className="grid gap-4 sm:grid-cols-2">
          {pair.map((f) => (
            <figure key={f.id}>
              <img src={f.dataUrl} alt={f.name} className="w-full rounded-[12px] bg-subtle object-contain" />
              <figcaption className="mt-2 flex items-center gap-2 text-[13px]"><Chip tone={f.tag === "After" ? "green" : "amber"}>{f.tag || f.kind}</Chip>{fmtDate(f.date)}{f.tooth ? ` · Tooth ${f.tooth}` : ""}</figcaption>
            </figure>
          ))}
        </div>
        <Button variant="ghost" icon={X} className="mt-3" onClick={() => setCompare([])}>Clear selection</Button>
      </Modal>
    </div>
  );
}
