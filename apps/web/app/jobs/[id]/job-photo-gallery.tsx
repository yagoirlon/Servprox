"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

type Photo = Awaited<ReturnType<typeof api.jobPhotos>>[number];
const base = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

function PhotoPreview({ photo }: { photo: Photo }) {
  const [src, setSrc] = useState("");
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let url = "";
    fetch(base + "/api/photos/" + encodeURIComponent(photo.id) + "/file", {
      credentials: "include", signal: controller.signal,
    }).then(async res => {
      if (!res.ok) throw new Error("Imagem indisponível");
      const blob = await res.blob();
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(blob);
      setSrc(url);
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [photo.id]);
  return <figure className="overflow-hidden rounded-xl border border-border">
    {src ? <a href={src} target="_blank" rel="noopener noreferrer" aria-label="Ampliar fotografia"><img src={src} alt={photo.fileName || "Registro fotográfico do serviço"} className="aspect-[4/3] w-full object-cover print:object-contain" /></a>
      : <div className="grid aspect-[4/3] place-items-center bg-surface-200 text-sm text-fg-muted">{failed ? "Imagem indisponível" : "Carregando foto…"}</div>}
    <figcaption className="space-y-1 p-3 text-xs"><p className="break-all font-medium">{photo.fileName || "Fotografia"}</p><time dateTime={photo.uploadedAt}>{new Date(photo.uploadedAt).toLocaleString("pt-BR")}</time></figcaption>
  </figure>;
}


async function openPhotoReport(jobId: string, photos: Photo[]) {
  const win = window.open("", "_blank");
  if (!win) throw new Error("Permita pop-ups para abrir o relatório.");
  win.opener = null;
  const urls: string[] = [];
  try {
    const doc = win.document;
    doc.title = "Servprox — Relatório fotográfico";
    doc.documentElement.lang = "pt-BR";
    const style = doc.createElement("style");
    style.textContent = "body{font:15px system-ui;margin:32px;color:#17201b}figure{margin:24px 0;break-inside:avoid}img{max-width:100%;max-height:580px;object-fit:contain}figcaption{margin-top:8px}@page{size:A4;margin:15mm}@media print{button{display:none}}";
    doc.head.append(style);
    const title = doc.createElement("h1");
    title.textContent = "Relatório fotográfico — Servprox";
    const info = doc.createElement("p");
    info.textContent = "Ordem: " + jobId + " · " + new Date().toLocaleDateString("pt-BR");
    doc.body.append(title, info);
    for (const photo of photos) {
      const res = await fetch(base + "/api/photos/" + encodeURIComponent(photo.id) + "/file", { credentials: "include" });
      if (!res.ok) throw new Error("Não foi possível carregar uma fotografia.");
      const url = URL.createObjectURL(await res.blob());
      urls.push(url);
      const fig = doc.createElement("figure");
      const img = doc.createElement("img");
      img.src = url;
      img.alt = "Registro do serviço";
      const cap = doc.createElement("figcaption");
      cap.textContent = (photo.fileName || "Fotografia") + " · " + new Date(photo.uploadedAt).toLocaleString("pt-BR");
      fig.append(img, cap);
      doc.body.append(fig);
      await img.decode();
    }
    const button = doc.createElement("button");
    button.textContent = "Imprimir / salvar PDF";
    button.onclick = () => win.print();
    doc.body.prepend(button);
    win.addEventListener("pagehide", () => urls.forEach(url => URL.revokeObjectURL(url)), { once: true });
  } catch (error) {
    urls.forEach(url => URL.revokeObjectURL(url));
    win.close();
    throw error;
  }
}

export function JobPhotoGallery({ jobId }: { jobId: string }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
  const [reportBusy, setReportBusy] = useState(false);
  const [sharing,setSharing]=useState<string|null>(null);
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    setLoading(true); setError("");
    api.jobPhotos(jobId).then(data => { if (active) setPhotos(data); })
      .catch(() => { if (active) setError("Não foi possível carregar as fotografias."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [jobId, reload]);
  async function upload(files: FileList | null) {
    if (!files || busy) return;
    const selected = Array.from(files);
    if (!selected.length) return;
    setBusy(true); setError(""); setNotice("");
    let count = 0;
    try {
      if (selected.length > 10) throw new Error("Selecione até 10 fotografias por vez.");
      for (const file of selected) {
        if (file.size > 25 * 1024 * 1024) throw new Error("Cada fotografia deve ter até 25 MB.");
        const result = await api.uploadJobPhoto(jobId, file);
        setPhotos(old => [...old, result]); count++;
      }
      setNotice(count + " fotografia(s) enviada(s).");
    } catch (err) {
      setError((count ? count + " foto(s) enviada(s). " : "") + (err instanceof Error && !/^\d{3}:/.test(err.message) ? err.message : "Não foi possível enviar todas as fotos. Confira a galeria antes de tentar novamente."));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
      if (camera.current) camera.current.value = "";
    }
  }
  async function toggleShare(photo:Photo){
    if(sharing)return;
    const next=!photo.sharedWithCustomer;
    if(next&&!window.confirm("Confirma que esta foto pode ser compartilhada com o cliente desta ordem? Confira pessoas, documentos, dados privados e autorização antes de continuar."))return;
    setSharing(photo.id);setError("");setNotice("");
    try{const updated=await api.shareJobPhoto(photo.id,next);setPhotos(old=>old.map(p=>p.id===updated.id?{...p,sharedWithCustomer:updated.sharedWithCustomer}:p));setNotice(next?"Foto autorizada para o cliente.":"Compartilhamento removido.");}
    catch{setError("Não foi possível alterar o compartilhamento. Verifique sua permissão.");}finally{setSharing(null);}
  }
  return <Card>
    <CardHeader><CardTitle>Registro fotográfico</CardTitle><CardDescription>Documente o serviço e mantenha as evidências organizadas nesta ordem.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      <div className="flex flex-wrap gap-2 print:hidden">
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => void upload(e.target.files)} />
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e => void upload(e.target.files)} />
        <Button size="sm" disabled={busy || loading} onClick={() => camera.current?.click()}>Tirar foto</Button>
        <Button size="sm" variant="secondary" disabled={busy || loading} onClick={() => input.current?.click()}>Adicionar fotos</Button>
        <Button size="sm" variant="secondary" disabled={busy || loading} onClick={() => setReload(n => n + 1)}>Atualizar</Button>
        <Button size="sm" variant="secondary" disabled={busy || loading || reportBusy || !photos.length} onClick={async () => {
          setReportBusy(true); setError("");
          try { await openPhotoReport(jobId, photos); }
          catch (err) { setError(err instanceof Error ? err.message : "Falha ao gerar relatório."); }
          finally { setReportBusy(false); }
        }}>{reportBusy ? "Preparando relatório…" : "Relatório fotográfico"}</Button>
      </div>
      {busy && <p role="status" className="text-sm">Enviando fotografias…</p>}
      {notice && <p role="status" className="text-sm text-green">{notice}</p>}
      {error && <p role="alert" className="text-sm text-red">{error}</p>}
      {loading ? <p role="status" className="text-sm text-fg-muted">Carregando galeria…</p> : photos.length ? <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{photos.map(photo => <div key={photo.id} className="space-y-2"><PhotoPreview photo={photo}/><div className="flex flex-wrap items-center justify-between gap-2 print:hidden"><span className="text-xs text-fg-muted">{photo.sharedWithCustomer?"Visível ao cliente":"Foto privada"}</span><Button size="sm" variant="secondary" disabled={!!sharing} onClick={()=>void toggleShare(photo)}>{sharing===photo.id?"Salvando…":photo.sharedWithCustomer?"Tornar privada":"Compartilhar com cliente"}</Button></div></div>)}</div> : !error ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-fg-muted">Nenhuma foto registrada. Adicione as primeiras evidências do atendimento.</p> : null}
    </CardContent>
  </Card>;
}
