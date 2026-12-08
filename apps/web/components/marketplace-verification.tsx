"use client";
import Link from "next/link";
import {useCallback,useEffect,useState} from "react";
import {marketplaceRequest,type VerificationAccount,type VerificationQueueItem,type VerificationStatus} from "@/lib/marketplace-api";

const labels:Record<VerificationStatus,string>={unverified:"Não analisado",pending:"Em análise",approved:"Aprovado",rejected:"Ajustes necessários",revoked:"Selo revogado"};
const actions:Record<string,string>={submit:"Solicitação enviada",withdraw:"Solicitação retirada",approve:"Perfil aprovado",reject:"Ajustes solicitados",revoke:"Selo revogado",invalidate:"Nova análise necessária"};
const primary="rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50";
const secondary="rounded-xl border border-border px-4 py-2.5 text-sm font-bold disabled:opacity-50";
const field="mt-1 w-full rounded-lg border border-border bg-surface-50 p-3 text-sm";
function Badge({status}:{status:VerificationStatus}){
 return <span className={"inline-flex rounded-full px-3 py-1 text-xs font-bold "+(status==="approved"?"bg-teal-500/15 text-teal-700 dark:text-teal-300":status==="pending"?"bg-amber-500/15 text-amber-800 dark:text-amber-300":"bg-surface-300 text-fg-muted")}>{status==="approved"?"✓ ":""}{labels[status]}</span>;
}
function date(value:string|null){return value?new Date(value).toLocaleString("pt-BR"):"—";}
function errorText(e:unknown){return e instanceof Error?e.message:"Não foi possível concluir a operação.";}

export function MarketplaceVerificationPanel(){
 const [data,setData]=useState<VerificationAccount|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{setData(await marketplaceRequest<VerificationAccount>("/marketplace/me/verification"));},[]);
 useEffect(()=>{load().catch(e=>setError(errorText(e))).finally(()=>setLoading(false));},[load]);
 async function submit(action:"submit"|"withdraw"){
   if(!data?.profile||busy)return;
   setBusy(true);setError("");setNotice("");
   try{await marketplaceRequest("/marketplace/me/verification","POST",{action,revision:data.profile.revision});await load();setNotice(action==="submit"?"Solicitação encaminhada para análise.":"Solicitação retirada.");}
   catch(e){setError(errorText(e));}finally{setBusy(false);}
 }
 const profile=data?.profile;
 const eligible=!!profile?.published&&!profile.blocked&&!!data?.emailVerified;
 return <section className="space-y-5 rounded-2xl border border-border bg-surface-50 p-5 sm:p-7">
  <header className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-widest text-teal-700">Confiança no marketplace</p><h2 className="mt-1 text-2xl font-black">Verificação profissional</h2><p className="mt-2 max-w-2xl text-sm text-fg-muted">Solicite a análise do seu perfil comercial. A equipe avalia as informações públicas antes de aprovar o selo.</p></div><div className="flex flex-wrap items-center gap-2">{profile&&<Badge status={profile.status}/>}<button disabled={busy||loading} className={secondary} onClick={()=>{setError("");setLoading(true);load().catch(e=>setError(errorText(e))).finally(()=>setLoading(false));}}>Atualizar situação</button></div></header>
  {error&&<p role="alert" className="rounded-lg border border-red/30 bg-red/5 p-3 text-sm text-red">{error}</p>}
  {notice&&<p role="status" className="rounded-lg bg-teal-500/10 p-3 text-sm">{notice}</p>}
  {loading?<p role="status">Carregando verificação...</p>:data?<><div className="grid gap-3 sm:grid-cols-2"><div className="rounded-xl border border-border p-4"><p className="text-sm font-bold">1. Confirme seu e-mail</p><p className="mt-2 text-sm text-fg-muted">{data.emailVerified?"✓ E-mail confirmado":"Confirmação pendente"}</p>{!data.emailVerified&&<Link className="mt-3 inline-block text-sm font-bold text-teal-700 underline" href="/seguranca?tipo=prestador&modo=conta">Confirmar e-mail →</Link>}</div><div className="rounded-xl border border-border p-4"><p className="text-sm font-bold">2. Publique seu perfil</p><p className="mt-2 text-sm text-fg-muted">{profile?.blocked?"Perfil bloqueado":profile?.published?"✓ Perfil publicado":"Salve e publique seu perfil na aba Meu perfil."}</p></div></div>
  <div className="rounded-xl border border-border p-4"><p className="font-bold">3. Análise da equipe ServProx</p><p className="mt-2 text-sm text-fg-muted">{profile?.status==="approved"?"Seu perfil recebeu o selo de análise comercial. Alterações nos dados públicos ou bloqueio exigem nova avaliação.":profile?.status==="pending"?"Sua solicitação aguarda análise. Você pode retirá-la antes da decisão.":"Quando cumprir os requisitos, solicite a análise do perfil."}</p>
    {profile?.reason&&<p className="mt-3 whitespace-pre-wrap break-words rounded-lg bg-surface-300 p-3 text-sm"><strong>Retorno da equipe:</strong> {profile.reason}</p>}
    {profile?.requestedAt&&<p className="mt-3 text-xs text-fg-muted">Solicitado em {date(profile.requestedAt)} · Revisado em {date(profile.reviewedAt)}</p>}
    {profile?.status==="pending"?<button disabled={busy} className={secondary+" mt-4"} onClick={()=>void submit("withdraw")}>Retirar solicitação</button>:profile?.status!=="approved"&&<button disabled={!eligible||busy} className={primary+" mt-4"} onClick={()=>void submit("submit")}>{busy?"Enviando...":"Solicitar análise"}</button>}
  </div><div><h3 className="font-bold">Histórico de análise</h3>{data.history.length?<ol className="mt-3 divide-y divide-border rounded-xl border border-border">{data.history.map((event,i)=><li key={event.createdAt+i} className="p-3"><p className="text-sm font-semibold">{actions[event.action]??"Atualização"}</p><p className="text-xs text-fg-muted">{date(event.createdAt)}</p>{event.reason&&<p className="mt-1 break-words text-sm">{event.reason}</p>}</li>)}</ol>:<p className="mt-2 text-sm text-fg-muted">Nenhuma solicitação registrada.</p>}</div></>:<button className={secondary} onClick={()=>{setError("");setLoading(true);load().catch(e=>setError(errorText(e))).finally(()=>setLoading(false));}}>Tentar novamente</button>}
  <p className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-xs leading-relaxed">Beta local: análise de informações comerciais, não verificação documental de identidade, credenciais profissionais ou garantia de serviço. Não envie CPF, RG, fotos de documentos, dados bancários ou informações privadas.</p>
 </section>;
}

export function MarketplaceVerificationAdmin(){
 const [status,setStatus]=useState<Exclude<VerificationStatus,"unverified">>("pending");
 const [offset,setOffset]=useState(0);
 const [items,setItems]=useState<VerificationQueueItem[]>([]);
 const [hasMore,setHasMore]=useState(false);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [selected,setSelected]=useState<VerificationQueueItem|null>(null);
 const [reason,setReason]=useState("");
 const [checked,setChecked]=useState(false);
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{let active=true;setLoading(true);setError("");setItems([]);setSelected(null);marketplaceRequest<{items:VerificationQueueItem[];hasMore:boolean}>("/marketplace/verification-admin?status="+status+"&offset="+offset).then(data=>{if(active){setItems(data.items);setHasMore(data.hasMore);}}).catch(e=>{if(active)setError(errorText(e));}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[status,offset,refresh]);
 async function decide(action:"approve"|"reject"|"revoke"){
   if(!selected||busy||reason.trim().length<8||(action==="approve"&&!checked))return;
   setBusy(true);setError("");setNotice("");
   try{await marketplaceRequest("/marketplace/verification-admin/"+selected.id,"PATCH",{action,revision:selected.revision,reason:reason.trim(),checked});setSelected(null);setNotice("Decisão registrada com sucesso.");setOffset(0);setRefresh(v=>v+1);}
   catch(e){setError(errorText(e));}finally{setBusy(false);}
 }
 return <section className="space-y-5 rounded-2xl border border-border bg-surface-50 p-5 sm:p-7">
  <header><p className="text-xs font-bold uppercase tracking-widest text-teal-700">Administração restrita</p><h2 className="mt-1 text-2xl font-black">Fila de verificação</h2><p className="mt-2 text-sm text-fg-muted">Revise os dados comerciais publicados. Não peça documentos pessoais nesta versão. A justificativa será visível ao profissional.</p></header>
  <div className="flex flex-wrap gap-2">{(["pending","approved","rejected","revoked"] as const).map(value=><button disabled={busy} key={value} aria-pressed={status===value} className={status===value?primary:secondary} onClick={()=>{setStatus(value);setOffset(0);setSelected(null);setNotice("");}}>{labels[value]}</button>)}<button disabled={busy} className={secondary} onClick={()=>setRefresh(v=>v+1)}>Atualizar</button></div>
  {error&&<p role="alert" className="rounded-lg bg-red/5 p-3 text-sm text-red">{error}</p>}{notice&&<p role="status" className="rounded-lg bg-teal-500/10 p-3 text-sm">{notice}</p>}
  {loading?<p role="status">Buscando solicitações...</p>:items.length===0?<p className="rounded-xl border border-border p-5 text-sm text-fg-muted">Nenhum perfil nesta situação.</p>:<div className="grid gap-3 lg:grid-cols-2">{items.map(item=><article key={item.id} className="rounded-xl border border-border p-4"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold">{item.displayName}</h3><Badge status={item.status}/></div><p className="mt-2 text-sm text-fg-muted">{item.category} · {item.city}/{item.state}</p><p className="mt-2 text-xs text-fg-muted">Solicitação: {date(item.requestedAt)}</p><button className={secondary+" mt-3"} disabled={busy} onClick={()=>{setSelected(item);setReason("");setChecked(false);setError("");}}>Ver dados e decisão</button></article>)}</div>}
  <div className="flex gap-2">{offset>0&&<button disabled={busy||loading} className={secondary} onClick={()=>setOffset(v=>Math.max(0,v-25))}>Anterior</button>}{hasMore&&<button disabled={busy||loading} className={secondary} onClick={()=>setOffset(v=>v+25)}>Próxima</button>}</div>
  {selected&&<article className="space-y-4 rounded-xl border border-teal-600 p-5"><div className="flex flex-wrap justify-between gap-3"><h3 className="text-lg font-bold">{selected.displayName}</h3><button disabled={busy} className={secondary} onClick={()=>setSelected(null)}>Fechar</button></div><Badge status={selected.status}/><div className="grid gap-2 text-sm sm:grid-cols-2"><p><strong>Especialidade:</strong> {selected.category}</p><p><strong>Local:</strong> {selected.city}/{selected.state}</p><p><strong>WhatsApp comercial:</strong> {selected.whatsapp||"Não informado"}</p><p><strong>Publicação:</strong> {selected.blocked?"Bloqueado":selected.published?"Publicado":"Não publicado"}</p></div><p className="whitespace-pre-wrap break-words rounded-lg bg-surface-300 p-3 text-sm">{selected.description}</p>{selected.reason&&<p className="break-words text-sm">Última justificativa: {selected.reason}</p>}
    {(selected.status==="pending"||selected.status==="approved")&&<><label className="block text-sm font-bold">Justificativa para o profissional<textarea disabled={busy} rows={3} className={field} maxLength={300} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Explique objetivamente a decisão, sem dados pessoais."/></label><p className="text-xs text-fg-muted">Mínimo de 8 caracteres · {reason.length}/300</p>{selected.status==="pending"&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={checked} disabled={busy} onChange={e=>setChecked(e.target.checked)}/> Revisei os dados comerciais publicados e não estou declarando verificação documental de identidade.</label>}<div className="flex flex-wrap gap-2">{selected.status==="pending"?<><button disabled={busy||!checked||reason.trim().length<8||selected.blocked||!selected.published} className={primary} onClick={()=>void decide("approve")}>Aprovar perfil</button><button disabled={busy||reason.trim().length<8} className={secondary} onClick={()=>void decide("reject")}>Solicitar ajustes</button></>:<button disabled={busy||reason.trim().length<8} className={secondary} onClick={()=>void decide("revoke")}>Revogar selo</button>}</div></>}
  </article>}
 </section>;
}
