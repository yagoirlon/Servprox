"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {formatBillingMoney,type BillingCurrency} from "@ofp/shared";
import {PageHeader} from "@/components/page-header";
import {InvoiceStatusBadge} from "@/components/status-badge";
import {marketplaceRequest} from "@/lib/marketplace-api";
import {Card,CardContent} from "@/components/ui/card";
import {Button} from "@/components/ui/button";
type Summary={currency:BillingCurrency;receivedMonth:number;paymentCount:number;invoiceCount:number;recentPayments:{id:string;invoiceId:string;number:string;amount:number;paidAt:string;method:string}[];received:number;outstanding:number;overdue:number;draft:number;invoices:{id:string;number:string;total:number;paid:number;remaining:number;status:"draft"|"sent"|"paid"|"void";dueAt:string|null}[]};
export default function ReceivablesPage(){
 const [statusFilter,setStatusFilter]=useState("all");
 const [query,setQuery]=useState("");
 const [data,setData]=useState<Summary|null>(null);
 const [error,setError]=useState("");
 const [refresh,setRefresh]=useState(0);
 const [loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;setLoading(true);setError("");marketplaceRequest<Summary>("/invoices/receivables").then(row=>{if(active)setData(row)}).catch(e=>{if(active){setData(null);setError(e instanceof Error?e.message:"Não foi possível carregar os recebimentos.")}}).finally(()=>{if(active)setLoading(false)});return()=>{active=false}},[refresh]);
 const filtered=data?.invoices.filter(i=>(statusFilter==="all"||i.status===statusFilter)&&i.number.toLowerCase().includes(query.trim().toLowerCase()))??[];
 const methods:Record<string,string>={manual:"Manual",cash:"Dinheiro",check:"Cheque",card:"Cartão"};
 return <div className="space-y-5"><PageHeader title="Meus recebimentos" description="Acompanhe cobranças, pagamentos registrados e valores pendentes." actions={<Button onClick={()=>setRefresh(v=>v+1)} disabled={loading}>Atualizar</Button>}/>
 <p className="rounded-xl border border-border bg-surface-200 p-4 text-sm text-fg-muted">Os valores abaixo são registros contábeis do sistema, não saldo bancário disponível. A integração de PIX, divisão de pagamentos e repasses via Stripe Connect ainda não está habilitada. A moeda contábil é informada pelo servidor; não há conversão automática de valores.</p>
 {loading?<p role="status">Carregando recebimentos…</p>:error?<p role="alert" className="text-red">{error}</p>:data&&<>
 <p className="text-sm font-semibold">Moeda contábil: {data.currency==="BRL"?"Real brasileiro (BRL)":"Dólar americano (USD)"}</p>
 {data.currency==="USD"&&<p role="alert" className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 text-sm">O servidor está configurado em dólares. Para uma base de testes brasileira, configure BRL e reinicie a aplicação. Não há conversão automática de valores.</p>}
 <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{[["Recebido neste mês",data.receivedMonth],["Recebimentos registrados",data.received],["A receber",data.outstanding],["Vencidos",data.overdue],["Faturas em rascunho",data.draft]].map(([label,value])=><Card key={String(label)}><CardContent className="p-4"><p className="text-sm text-fg-muted">{label}</p><p className="mt-2 text-2xl font-bold tabular-nums">{formatBillingMoney(Number(value),data.currency)}</p></CardContent></Card>)}</div>
 <Card><CardContent className="space-y-3 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Faturas recentes</h2><Link href="/invoices">Gerenciar faturas</Link></div>
 <p className="text-xs text-fg-muted">Exibindo até 100 faturas recentes de {data.invoiceCount} registradas. A busca e o filtro se aplicam às faturas exibidas.</p>
 <div className="flex flex-wrap gap-3"><label className="text-xs text-fg-muted">Buscar número<input className="mt-1 block rounded-lg border border-border bg-surface-100 p-2 text-fg" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Número da fatura"/></label><label className="text-xs text-fg-muted">Situação<select className="mt-1 block rounded-lg border border-border bg-surface-100 p-2 text-fg" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">Todas</option><option value="draft">Rascunho</option><option value="sent">Enviada</option><option value="paid">Paga</option><option value="void">Cancelada</option></select></label></div>
 {filtered.length===0?<p className="text-sm text-fg-muted">Nenhuma fatura encontrada.</p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-border"><th className="p-2">Fatura</th><th className="p-2">Situação</th><th className="p-2">Vencimento</th><th className="p-2 text-right">Total</th><th className="p-2 text-right">Recebido</th><th className="p-2 text-right">Saldo</th></tr></thead><tbody>{filtered.map(i=><tr key={i.id} className="border-b border-border"><td className="p-2"><Link href={"/invoices/"+i.id}>{i.number}</Link></td><td className="p-2"><InvoiceStatusBadge status={i.status}/></td><td className="p-2">{i.dueAt?new Date(i.dueAt).toLocaleDateString("pt-BR"):"—"}</td><td className="p-2 text-right">{formatBillingMoney(i.total,data.currency)}</td><td className="p-2 text-right">{formatBillingMoney(i.paid,data.currency)}</td><td className="p-2 text-right">{i.status==="void"?"—":formatBillingMoney(i.remaining,data.currency)}</td></tr>)}</tbody></table></div>}
 </CardContent></Card>
 <Card><CardContent className="space-y-3 p-4"><h2 className="text-lg font-bold">Últimos pagamentos registrados</h2><p className="text-sm text-fg-muted">{data.paymentCount} pagamento(s) não cancelados no histórico. Valores recebidos não significam saldo bancário disponível.</p>{!data.recentPayments.length?<p className="text-sm">Nenhum pagamento registrado.</p>:<div className="divide-y divide-border">{data.recentPayments.map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-3"><div><Link className="font-semibold" href={"/invoices/"+p.invoiceId}>{p.number}</Link><p className="text-xs text-fg-muted">{methods[p.method]??"Outro"} · {new Date(p.paidAt).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})}</p></div><p className="font-bold tabular-nums text-green">{formatBillingMoney(p.amount,data.currency)}</p></div>)}</div>}</CardContent></Card></>}
 </div>
}
