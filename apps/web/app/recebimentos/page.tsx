"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {formatBillingMoney,type BillingCurrency} from "@ofp/shared";
import {PageHeader} from "@/components/page-header";
import {InvoiceStatusBadge} from "@/components/status-badge";
import {marketplaceRequest} from "@/lib/marketplace-api";
import {Card,CardContent} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
type Summary={currency:BillingCurrency;received:number;outstanding:number;overdue:number;draft:number;invoices:{id:string;number:string;total:number;paid:number;remaining:number;status:"draft"|"sent"|"paid"|"void";dueAt:string|null}[]};
export default function ReceivablesPage(){
 const [data,setData]=useState<Summary|null>(null);
 const [error,setError]=useState("");
 const [refresh,setRefresh]=useState(0);
 const [loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;setLoading(true);setError("");marketplaceRequest<Summary>("/invoices/receivables").then(row=>{if(active)setData(row)}).catch(e=>{if(active){setData(null);setError(e instanceof Error?e.message:"Não foi possível carregar os recebimentos.")}}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[refresh]);
 return <div className="space-y-5"><PageHeader title="Meus recebimentos" description="Acompanhe cobranças, pagamentos registrados e valores pendentes." actions={<Button onClick={()=>setRefresh(v=>v+1)} disabled={loading}>Atualizar</Button>}/>
 <p className="rounded-xl border border-border bg-surface-200 p-4 text-sm text-fg-muted">Os valores abaixo são registros contábeis do sistema, não saldo bancário disponível. A integração de PIX, divisão de pagamentos e repasses do Mercado Pago ainda não está habilitada. A moeda contábil é informada pelo servidor; não há conversão automática de valores.</p>
 {loading?<p role="status">Carregando recebimentos…</p>:error?<p role="alert" className="text-red">{error}</p>:data&&<>
 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Recebimentos registrados",data.received],["A receber",data.outstanding],["Vencidos",data.overdue],["Faturas em rascunho",data.draft]].map(([label,value])=><Card key={String(label)}><CardContent className="p-4"><p className="text-sm text-fg-muted">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{formatBillingMoney(Number(value),data.currency)}</p></CardContent></Card>)}</div>
 <Card><CardContent className="space-y-3 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Faturas recentes</h2><Link href="/invoices">Gerenciar faturas</Link></div>
 {data.invoices.length===0?<p className="text-sm text-fg-muted">Nenhuma fatura cadastrada.</p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-border"><th className="p-2">Fatura</th><th className="p-2">Situação</th><th className="p-2">Vencimento</th><th className="p-2 text-right">Total</th><th className="p-2 text-right">Recebido</th><th className="p-2 text-right">Saldo</th></tr></thead><tbody>{data.invoices.map(i=><tr key={i.id} className="border-b border-border"><td className="p-2"><Link href={"/invoices/"+i.id}>{i.number}</Link></td><td className="p-2"><InvoiceStatusBadge status={i.status}/></td><td className="p-2">{i.dueAt?new Date(i.dueAt).toLocaleDateString("pt-BR"):"—"}</td><td className="p-2 text-right">{formatBillingMoney(i.total,data.currency)}</td><td className="p-2 text-right">{formatBillingMoney(i.paid,data.currency)}</td><td className="p-2 text-right">{i.status==="void"?"—":formatBillingMoney(i.remaining,data.currency)}</td></tr>)}</tbody></table></div>}
 </CardContent></Card></>}
 </div>
}
