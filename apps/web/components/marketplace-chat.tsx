"use client";
import {useCallback,useEffect,useState} from "react";
import {marketplaceRequest} from "@/lib/marketplace-api";
type ChatMessage={id:string;sender:"provider"|"customer";body:string;createdAt:string};
type Thread={items:ChatMessage[];writable:boolean};
type Props={providerLeadId:string;leadId?:never;token?:never}|{providerLeadId?:never;leadId?:string;token?:string};
export function MarketplaceChat({providerLeadId,leadId,token}:Props){
 const [thread,setThread]=useState<Thread|null>(null);
 const [body,setBody]=useState("");
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const load=useCallback(async()=>{
   const result=providerLeadId?await marketplaceRequest<Thread>("/marketplace/me/leads/"+encodeURIComponent(providerLeadId)+"/messages"):await marketplaceRequest<Thread>("/marketplace/tracking/messages","POST",leadId?{leadId}:{token});
   return result;
 },[providerLeadId,leadId,token]);
 useEffect(()=>{let active=true;setLoading(true);setThread(null);setError("");load().then(data=>{if(active)setThread(data)}).catch(e=>{if(active)setError(e.message)}).finally(()=>{if(active)setLoading(false)});return()=>{active=false};},[load]);
 async function refresh(){setLoading(true);setError("");try{setThread(await load())}catch(e){setError(e instanceof Error?e.message:"Falha ao carregar mensagens.")}finally{setLoading(false)}}
 async function send(e:React.FormEvent){e.preventDefault();if(busy||!body.trim()||!thread?.writable)return;setBusy(true);setError("");try{if(providerLeadId)await marketplaceRequest("/marketplace/me/leads/"+encodeURIComponent(providerLeadId)+"/messages","POST",{body:body.trim()});else await marketplaceRequest("/marketplace/tracking/messages/send","POST",{...(leadId?{leadId}:{token}),body:body.trim()});setBody("");await refresh();}catch(e){setError(e instanceof Error?e.message:"Não foi possível enviar.")}finally{setBusy(false)}}
 const own=providerLeadId?"provider":"customer";
 return <section className="space-y-3 rounded-xl border border-slate-300 bg-white p-4 text-slate-900"><div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">Conversa sobre o serviço</h3><button className="rounded border px-3 py-2 text-sm" disabled={loading||busy} onClick={()=>void refresh()}>Atualizar mensagens</button></div><p className="text-xs text-slate-500">Conversa privada. Não envie senhas, documentos bancários ou outras informações sensíveis.</p>
 {error&&<p role="alert" className="text-sm text-red-700">{error}</p>}
 {loading&&!thread?<p role="status">Carregando…</p>:thread&&<><div aria-label="Mensagens recentes" className="max-h-80 space-y-2 overflow-y-auto rounded-lg bg-slate-50 p-3">{thread.items.length===0?<p className="text-sm text-slate-500">Ainda não há mensagens.</p>:thread.items.map(m=><article key={m.id} className={"max-w-[90%] rounded-xl border p-3 "+(m.sender===own?"ml-auto border-teal-200 bg-teal-50":"mr-auto border-slate-200 bg-white")}><p className="text-xs font-semibold">{m.sender===own?"Você":m.sender==="provider"?"Prestador":"Cliente"}</p><p className="mt-1 whitespace-pre-wrap break-words text-sm">{m.body}</p><time className="mt-1 block text-xs text-slate-500">{new Date(m.createdAt).toLocaleString("pt-BR")}</time></article>)}</div><p className="text-xs text-slate-500">Últimas 100 mensagens. Atualize para consultar novas respostas.</p>{thread.writable?<form onSubmit={send} className="space-y-2"><label className="block text-sm font-semibold">Sua mensagem<textarea maxLength={2000} required rows={3} className="mt-1 block w-full rounded-lg border border-slate-300 p-3 text-slate-900" value={body} onChange={e=>setBody(e.target.value)}/></label><button disabled={busy||loading||!body.trim()} className="rounded-lg bg-teal-700 px-4 py-2 font-semibold text-white disabled:opacity-50">{busy?"Enviando…":"Enviar mensagem"}</button></form>:<p className="text-sm">Conversa encerrada. O histórico permanece disponível.</p>}</>}
 </section>;
}
