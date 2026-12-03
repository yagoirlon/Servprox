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

export function JobPhotoGallery({ jobId }: { jobId: string }) {
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);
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
  return <Card>
    <CardHeader><CardTitle>Registro fotográfico</CardTitle><CardDescription>Documente o serviço e mantenha as evidências organizadas nesta ordem.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      <div className="flex flex-wrap gap-2 print:hidden">
        <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => void upload(e.target.files)} />
        <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={e => void upload(e.target.files)} />
        <Button size="sm" disabled={busy || loading} onClick={() => camera.current?.click()}>Tirar foto</Button>
        <Button size="sm" variant="secondary" disabled={busy || loading} onClick={() => input.current?.click()}>Adicionar fotos</Button>
        <Button size="sm" variant="secondary" disabled={busy || loading} onClick={() => setReload(n => n + 1)}>Atualizar</Button>
      </div>
      {busy && <p role="status" className="text-sm">Enviando fotografias…</p>}
      {notice && <p role="status" className="text-sm text-green">{notice}</p>}
      {error && <p role="alert" className="text-sm text-red">{error}</p>}
      {loading ? <p role="status" className="text-sm text-fg-muted">Carregando galeria…</p> : photos.length ? <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{photos.map(photo => <PhotoPreview key={photo.id} photo={photo} />)}</div> : !error ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-fg-muted">Nenhuma foto registrada. Adicione as primeiras evidências do atendimento.</p> : null}
    </CardContent>
  </Card>;
}
