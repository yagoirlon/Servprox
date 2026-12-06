"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {MarketplaceChat} from "@/components/marketplace-chat";
import {CustomerPhotoGallery} from "@/components/customer-photo-gallery";
import {formatBillingMoney,type BillingCurrency} from "@ofp/shared";
import {marketplaceRequest,money} from "@/lib/marketplace-api";
type Tracking={billingCurrency:BillingCurrency;revision:string|null;status:string;title:string|null;description:string|null;priceCents:number|null;date:string|null;provider:string;jobStatus:string|null;reviewed:boolean;invoices:{number:string;total:number;status:string;remaining:number}[]};
const labels:Record<string,string>={new:"Solicitação recebida",contacted:"Em negociação",closed:"Encerrada pelo profissional",quoted:"Aguardando sua aprovação",approved:"Proposta aprovada",declined:"Proposta recusada",lead:"Aguardando agendamento",scheduled:"Agendado",in_progress:"Em andamento",completed:"Concluído",canceled:"Cancelado"};
const button="rounded-lg bg-teal-700 px-5 py-3 font-semibold text-white disabled:opacity-50";
export default function TrackingPage(){
 const [token,setToken]=useState("");
 const [leadId,setLeadId]=useState("");
 const [saved,setSaved]=useState(false);
 const access=leadId?{leadId}:{token};
 const [data,setData]=useState<Tracking|null>(null);
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [revision,setRevision]=useState(0);
 const [rating,setRating]=useState(5);
 const [comment,setComment]=useState("");
 const [confirm,setConfirm]=useState<"approve"|"decline"|null>(null);
 useEffect(()=>{const value=window.location.hash.slice(1);const id=new URLSearchParams(window.location.search).get("pedido")??"";setToken(value);setLeadId(id);if(!id&&!/^[a-f0-9]{64}$/.test(value)){setError("Abra o link privado recebido do profissional.");setLoading(false);}},[]);
 useEffect(()=>{if(!leadId&&!/^[a-f0-9]{64}$/.test(token))return;let active=true;setLoading(true);setError("");marketplaceRequest<Tracking>("/marketplace/tracking","POST",leadId?{leadId}:{token}).then(value=>{if(active)setData(value)}).catch(e=>{if(active){setData(null);setError(e instanceof Error?e.message:"Não foi possível consultar.")}}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[token,leadId,revision]);
 async function decide(){if(!confirm||busy)return;setBusy(true);setError("");try{await marketplaceRequest("/marketplace/tracking/decision","POST",{...access,decision:confirm,...(leadId?{revision:data?.revision}:{})});setConfirm(null);setRevision(v=>v+1);}catch(e){setError(e instanceof Error?e.message:"Não foi possível registrar a decisão.");}finally{setBusy(false)}}
 return <main className="min-h-screen bg-slate-50 px-5 py-10 text-slate-900"><div className="mx-auto max-w-2xl space-y-5"><header><Link href="/servicos" className="text-xl font-black text-teal-800">Servprox</Link><h1 className="mt-4 text-3xl font-bold">Acompanhar serviço</h1><p className="mt-2 text-sm text-slate-600">Acompanhe sua proposta ou serviço de forma privada. Não compartilhe links de acesso.</p></header>
 <Link href="/cliente" className="inline-block text-sm font-semibold text-teal-800">← Minha conta e meus serviços</Link>
 {token&&!leadId&&data&&<div className="rounded-lg border bg-white p-4"><p className="text-sm">Guarde este serviço na sua conta para acessar mesmo quando o link for renovado.</p><button className="mt-2 rounded border px-3 py-2 text-sm" disabled={busy||saved} onClick={async()=>{setBusy(true);setError("");try{await marketplaceRequest("/marketplace/consumer/claim","POST",{token});setSaved(true);}catch(e){setError(e instanceof Error?e.message:"Não foi possível vincular.");}finally{setBusy(false);}}}>{saved?"Serviço vinculado":"Vincular à minha conta (faça login primeiro)"}</button></div>}
 {error&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-800">{error}</p>}
 {loading?<p role="status">Carregando solicitação…</p>:data&&<section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
 <p className="rounded-lg bg-teal-50 p-3 font-semibold text-teal-900">{labels[data.status]??data.status}</p>
 <div><p className="text-sm text-slate-500">Prestador</p><h2 className="text-xl font-bold">{data.provider}</h2></div>
 {data.title&&<div><h3 className="font-bold">{data.title}</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm">{data.description}</p></div>}
 {data.priceCents!=null&&<div className="border-t pt-4"><p className="text-sm text-slate-600">Valor da proposta</p><p className="text-3xl font-bold text-teal-800">{money(data.priceCents)}</p></div>}
 {data.date&&<p>Previsão de atendimento: {data.date.split("-").reverse().join("/")}</p>}
 {data.status==="approved"&&<p className="rounded-lg bg-slate-100 p-3">Ordem de serviço: {data.jobStatus?labels[data.jobStatus]??data.jobStatus:"indisponível"}. Nenhum pagamento foi cobrado por esta aprovação.</p>}
 {data.status==="quoted"&&<div className="space-y-3 border-t pt-4">{confirm?<><p>Confirma {confirm==="approve"?"a aprovação do valor e do serviço descrito":"a recusa desta proposta"}?</p><div className="flex flex-wrap gap-2"><button disabled={busy} className={button} onClick={()=>void decide()}>Confirmar</button><button disabled={busy} className="rounded-lg border px-4 py-3" onClick={()=>setConfirm(null)}>Voltar</button></div></>:<div className="flex flex-wrap gap-2"><button disabled={busy} className={button} onClick={()=>setConfirm("approve")}>Aprovar orçamento</button><button disabled={busy} className="rounded-lg border px-4 py-3" onClick={()=>setConfirm("decline")}>Recusar proposta</button></div>}</div>}
 {data.status==="approved"&&<section className="space-y-3 border-t pt-4"><h3 className="font-bold">Minhas faturas</h3>{!data.invoices?.length?<p className="text-sm text-slate-600">Nenhuma cobrança enviada.</p>:data.invoices.map((invoice,i)=><div key={i} className="rounded-lg border p-3"><p className="font-semibold">{invoice.number} · {invoice.status==="paid"?"Paga":"Enviada"}</p><p>Total: {formatBillingMoney(invoice.total,data.billingCurrency)} · Saldo: {formatBillingMoney(invoice.remaining,data.billingCurrency)}</p></div>)}<p className="text-xs text-slate-500">Combine o pagamento diretamente com o profissional. PIX integrado ainda não disponível.</p></section>}
 {data.status==="approved"&&<CustomerPhotoGallery key={leadId||token} {...(leadId?{leadId}:{token})}/>}
 <MarketplaceChat key={leadId||token} {...(leadId?{leadId}:{token})}/>
 {data.jobStatus==="completed"&&<section className="space-y-3 border-t pt-4"><h3 className="font-bold">Avaliar atendimento</h3>{data.reviewed?<p>Este serviço já foi avaliado.</p>:<form className="space-y-3" onSubmit={async e=>{e.preventDefault();if(busy)return;setBusy(true);setError("");try{await marketplaceRequest("/marketplace/tracking/review","POST",{...access,rating,comment});setRevision(v=>v+1);}catch(err){setError(err instanceof Error?err.message:"Não foi possível avaliar.");}finally{setBusy(false);}}}><label className="block text-sm">Nota<select className="ml-3 rounded border p-2" value={rating} onChange={e=>setRating(Number(e.target.value))}>{[5,4,3,2,1].map(n=><option key={n} value={n}>{n} estrela(s)</option>)}</select></label><label className="block text-sm">Comentário (opcional)<textarea className="mt-1 block w-full rounded border p-2" maxLength={1000} value={comment} onChange={e=>setComment(e.target.value)}/></label><button className={button} disabled={busy}>Enviar avaliação</button></form>}</section>}
 </section>}
 <button disabled={busy||loading||(!token&&!leadId)} className="rounded-lg border bg-white px-4 py-2 text-sm" onClick={()=>setRevision(v=>v+1)}>Atualizar situação</button><p className="text-xs text-slate-500">Versão de testes. Não há cobrança automática, garantia de contratação ou verificação de identidade.</p></div></main>
}
