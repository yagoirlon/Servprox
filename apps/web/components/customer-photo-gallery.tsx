"use client";
import {useEffect,useRef,useState} from "react";
import {marketplaceRequest} from "@/lib/marketplace-api";
type Photo={id:string;uploadedAt:string;contentType:string};
const base=process.env.NEXT_PUBLIC_API_URL??"http://localhost:3001";
function SharedPhoto({photo,leadId,token}:{photo:Photo;leadId?:string;token?:string}){
 const [src,setSrc]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const ref=useRef<AbortController|null>(null);
 const url=useRef("");
 useEffect(()=>()=>{ref.current?.abort();if(url.current)URL.revokeObjectURL(url.current)},[]);
 async function open(){if(busy)return;setBusy(true);setError("");const controller=new AbortController();ref.current=controller;try{
  const response=await fetch(base+"/api/marketplace/tracking/photos/file",{method:"POST",credentials:"include",headers:{"Content-Type":"application/json"},body:JSON.stringify({...(leadId?{leadId}:{token}),photoId:photo.id}),signal:controller.signal,cache:"no-store"});
  if(!response.ok)throw new Error("Foto indisponível.");
  const blob=await response.blob();if(controller.signal.aborted)return;
  if(url.current)URL.revokeObjectURL(url.current);url.current=URL.createObjectURL(blob);setSrc(url.current);
 }catch(e){if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Não foi possível carregar.");}finally{if(!controller.signal.aborted)setBusy(false);}}
 return <figure className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 p-3">{src?<a href={src} target="_blank" rel="noopener noreferrer"><img src={src} alt="Fotografia compartilhada do serviço" className="aspect-[4/3] w-full object-contain"/></a>:<button className="w-full rounded-lg border bg-white p-6 text-sm font-semibold" disabled={busy} onClick={()=>void open()}>{busy?"Carregando…":"Visualizar fotografia"}</button>}{error&&<p role="alert" className="text-xs text-red-700">{error}</p>}<figcaption className="mt-2 text-xs text-slate-600">{new Date(photo.uploadedAt).toLocaleString("pt-BR")}</figcaption></figure>;
}
export function CustomerPhotoGallery({leadId,token}:{leadId?:string;token?:string}){
 const [items,setItems]=useState<Photo[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [revision,setRevision]=useState(0);
 useEffect(()=>{let active=true;setLoading(true);setError("");setItems([]);marketplaceRequest<{items:Photo[]}>("/marketplace/tracking/photos","POST",leadId?{leadId}:{token}).then(data=>{if(active)setItems(data.items)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[leadId,token,revision]);
 return <section className="space-y-3 border-t pt-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">Fotos do serviço</h3><button className="rounded border px-3 py-2 text-sm" disabled={loading} onClick={()=>setRevision(n=>n+1)}>Atualizar fotos</button></div><p className="text-xs text-slate-500">Somente fotografias autorizadas pelo prestador aparecem aqui.</p>{loading?<p role="status">Carregando fotos…</p>:error?<p role="alert" className="text-sm text-red-700">{error}</p>:items.length?<div className="grid gap-3 sm:grid-cols-2">{items.map(photo=><SharedPhoto key={photo.id} photo={photo} leadId={leadId} token={token}/>)}</div>:<p className="text-sm text-slate-600">Nenhuma fotografia compartilhada ainda.</p>}</section>;
}
