"use client";
import {useEffect,useState} from "react";
import {marketplaceRequest} from "@/lib/marketplace-api";
type History={name:string;contact:string;linked:boolean;summary:{total:number;active:number;completed:number};history:{id:string;title:string|null;status:string;jobStatus:string|null;createdAt:string;rating:number|null}[]};
const labels:Record<string,string>={new:"Recebida",contacted:"Em negociação",closed:"Encerrada",quoted:"Orçamento enviado",approved:"Aprovada",declined:"Recusada",lead:"Aguardando agendamento",scheduled:"Agendado",in_progress:"Em andamento",completed:"Concluído",canceled:"Cancelado"};
export function MarketplaceCustomerHistory({leadId}:{leadId:string}){
 const [data,setData]=useState<History|null>(null);
 const [error,setError]=useState("");
 useEffect(()=>{let active=true;marketplaceRequest<History>("/marketplace/me/leads/"+encodeURIComponent(leadId)+"/customer").then(v=>{if(active)setData(v);}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Não foi possível consultar.");});return()=>{active=false};},[leadId]);
 return <section className="space-y-3 rounded-xl border border-border p-4" aria-label="Perfil do cliente">
 <h3 className="font-bold">Perfil do cliente</h3>
 {error?<p role="alert">{error}</p>:!data?<p role="status">Carregando histórico…</p>:<>
 <p className="break-words font-semibold">{data.name}</p><p className="break-words text-sm text-fg-muted">{data.contact}</p>
 <p className="text-xs text-fg-muted">{data.linked?"Conta vinculada ao pedido; identidade não verificada.":"Pedido sem conta vinculada. Apenas este atendimento está disponível."} O histórico é restrito à sua empresa.</p>
 <div className="grid grid-cols-3 gap-2">{[["Solicitações",data.summary.total],["Ativos",data.summary.active],["Concluídos",data.summary.completed]].map(([label,count])=><div className="rounded-lg border border-border p-2" key={label}><p className="text-xs text-fg-muted">{label}</p><p className="text-xl font-bold">{count}</p></div>)}</div>
 <h4 className="text-sm font-semibold">Últimos 50 pedidos nesta empresa</h4>
 <ul className="space-y-2">{data.history.map(item=><li key={item.id} className="rounded-lg border border-border p-3 text-sm"><p className="break-words font-semibold">{item.title??"Solicitação de orçamento"}</p><p>{labels[item.jobStatus??item.status]??"Em análise"} · {new Date(item.createdAt).toLocaleDateString("pt-BR")}</p>{item.rating!==null&&<p className="text-xs text-fg-muted">Avaliação do atendimento: {item.rating}/5</p>}</li>)}</ul>
 </>}
 </section>;
}
