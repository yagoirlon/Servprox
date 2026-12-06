"use client";

import Link from "next/link";
import {MarketplaceAvatar} from "@/components/marketplace-avatar";
import { useEffect, useState } from "react";
import { categories, categoryGroups, popularCategories, marketplaceStates } from "@ofp/shared";
import { marketplaceRequest, type PublicProfile } from "@/lib/marketplace-api";

export default function PublicServicesPage() {
  const [category, setCategory] = useState("");
  const [showAllCategories, setShowAllCategories] = useState(false);
  const [city, setCity] = useState("Teresina");
  const [uf,setUf]=useState("PI");
  const [search,setSearch]=useState({category:"",city:"Teresina",state:"PI"});
  const [offset,setOffset]=useState(0);
  const [results,setResults]=useState<PublicProfile[]>([]);
  const [hasMore,setHasMore]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [selected,setSelected]=useState<PublicProfile|null>(null);
  const [viewProfile,setViewProfile]=useState<PublicProfile|null>(null);
  const [stats,setStats]=useState<{completed:number;inProgress:number;average:number;reviewCount:number}|null>(null);
  const [statsError,setStatsError]=useState(false);
  useEffect(()=>{
    if(!viewProfile)return;
    let active=true;
    marketplaceRequest<{completed:number;inProgress:number;average:number;reviewCount:number}>("/marketplace/profiles/"+encodeURIComponent(viewProfile.id)+"/statistics").then(value=>{if(active)setStats(value);}).catch(()=>{if(active)setStatsError(true);});
    return ()=>{active=false;};
  },[viewProfile]);
  const [consumer,setConsumer]=useState<{name:string;email:string}|null>(null);
  useEffect(()=>{let active=true;marketplaceRequest<{name:string;email:string}>("/marketplace/consumer/me").then(v=>{if(active)setConsumer(v);}).catch(()=>{});return()=>{active=false};},[]);
  const [customerName,setCustomerName]=useState("");
  const [contact,setContact]=useState("");
  const [message,setMessage]=useState("");
  const [consent,setConsent]=useState(false);
  const [sending,setSending]=useState(false);
  const [feedback,setFeedback]=useState("");
  const [trackingToken,setTrackingToken]=useState("");
  const [linked,setLinked]=useState(false);
  useEffect(()=>{
    let cancelled=false;
    setLoading(true);setError("");setResults([]);
    const params=new URLSearchParams({offset:String(offset)});
    if(search.category)params.set("category",search.category);
    if(search.city.trim())params.set("city",search.city.trim());
    if(search.state)params.set("state",search.state);
    marketplaceRequest<{items:PublicProfile[];hasMore:boolean}>("/marketplace/profiles?"+params).then(data=>{if(!cancelled){setResults(data.items);setHasMore(data.hasMore);}}).catch(e=>{if(!cancelled){setError(e instanceof Error?e.message:"Falha na busca.");setHasMore(false);}}).finally(()=>{if(!cancelled)setLoading(false);});
    return ()=>{cancelled=true};
  },[search,offset]);
  async function sendQuote(event:React.FormEvent){
    event.preventDefault();if(!selected||sending)return;
    setSending(true);setFeedback("");setTrackingToken("");
    try{const result=await marketplaceRequest<{token:string;linked:boolean}>("/marketplace/leads","POST",{profileId:selected.id,customerName,contact,message,consent});setTrackingToken(result.token);setLinked(result.linked);setSelected(null);setCustomerName("");setContact("");setMessage("");setConsent(false);setFeedback("Pedido enviado! O profissional poderá entrar em contato pelos dados fornecidos.");}
    catch(e){setFeedback(e instanceof Error?e.message:"Não foi possível enviar.");}
    finally{setSending(false);}
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <Link href="/servicos" className="flex items-center gap-3 text-slate-900 no-underline">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-700 font-black text-white">SP</span>
            <span className="text-xl font-black tracking-tight">Serv<span className="text-teal-700">Prox</span></span>
          </Link>
          <Link href="/cliente" className="rounded-lg border border-teal-700 px-4 py-2.5 text-sm font-semibold text-teal-800">Área do cliente</Link>
          <Link href="/marketplace" className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 no-underline hover:bg-slate-100">Área do profissional</Link>
          <Link href="/cadastro" className="rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white no-underline">Cadastrar meu serviço</Link>
        </div>
      </header>
      {trackingToken&&<section role="status" className="mx-auto my-4 max-w-6xl rounded-xl border border-teal-200 bg-teal-50 p-4"><p className="font-bold">Solicitação enviada!</p><p className="text-sm">{linked?"Seu pedido foi vinculado à sua conta e está disponível em Meus serviços.":"Guarde o link privado de acompanhamento ou vincule o pedido à sua conta de cliente."}</p><div className="mt-2 flex flex-wrap gap-4"><Link className="font-semibold underline" href={"/acompanhar#"+trackingToken}>Acompanhar solicitação</Link><Link className="font-semibold underline" href="/cliente">Meus serviços</Link></div></section>}
      <section className="bg-slate-900 text-white">
        <div className="mx-auto max-w-6xl px-5 py-12 md:py-20">
          <p className="mb-4 text-xs font-bold uppercase tracking-widest text-teal-300">Serviços perto de você</p>
          <h1 className="max-w-3xl text-4xl font-black tracking-tight md:text-6xl">Encontre o profissional certo para o seu serviço.</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">Pesquise por especialidade e cidade. Encontre prestadores cadastrados e envie uma solicitação de orçamento.</p>
          <form className="mt-8 grid gap-3 rounded-2xl bg-white p-4 text-slate-900 sm:grid-cols-[1fr_1fr_90px_auto]" onSubmit={(event) => { event.preventDefault(); setOffset(0); setSearch({ category, city, state:uf }); }}>
            <label className="text-xs font-bold text-slate-600">Qual serviço?
              <select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900">
                <option value="">Todos os serviços</option>
                {categoryGroups.map((group) => <optgroup key={group.name} label={group.name}>{group.items.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</optgroup>)}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-600">Em qual cidade?
              <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Ex.: Teresina" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900" />
            </label>
            <label className="text-xs font-bold text-slate-600">UF<select value={uf} onChange={e=>setUf(e.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-2 py-3 text-sm"><option value="">Todas</option>{marketplaceStates.map(s=><option key={s}>{s}</option>)}</select></label>
            <button type="submit" className="self-end rounded-lg bg-teal-700 px-6 py-3 font-bold text-white hover:bg-teal-800">Buscar profissionais</button>
          </form>
        </div>
      </section>
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10">
        <section aria-labelledby="categories-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 id="categories-heading" className="text-xl font-bold">{showAllCategories ? "Todas as categorias" : "Categorias em destaque"}</h2>
            <button type="button" aria-expanded={showAllCategories} aria-controls="category-cards" onClick={() => setShowAllCategories((value) => !value)} className="rounded-lg border border-teal-700 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50">{showAllCategories ? "Mostrar menos" : "Ver todas (" + categories.length + ")"}</button>
          </div>
          <div id="category-cards" className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {(showAllCategories ? categories : popularCategories).map((item) => (
              <button key={item.name} type="button" aria-pressed={search.category === item.name} onClick={() => {setCategory(item.name); setOffset(0); setSearch({ category: item.name, city, state:uf });}} className={"rounded-xl border bg-white p-4 text-left hover:border-teal-700 " + (search.category === item.name ? "border-teal-700 ring-1 ring-teal-700" : "border-slate-200")}>
                <span aria-hidden="true" className="mb-3 grid h-9 w-9 place-items-center rounded-lg bg-teal-50 text-xl font-bold text-teal-800">{item.icon}</span>
                <span className="text-sm font-bold">{item.name}</span>
              </button>
            ))}
          </div>
        </section>
        <section aria-labelledby="results-heading">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div><h2 id="results-heading" className="text-2xl font-bold">Profissionais</h2><p className="mt-1 text-sm text-slate-600" aria-live="polite">{results.length} {results.length === 1 ? "profissional" : "profissionais"} nesta página{search.city.trim() ? " em " + search.city : ""}</p></div>
            <button type="button" className="text-sm font-semibold text-teal-800 underline" onClick={() => { setCategory(""); setCity(""); setUf(""); setOffset(0); setSearch({category:"",city:"",state:""}); }}>Limpar filtros</button>
          </div>
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Beta local: perfis cadastrados pelos próprios profissionais, sem verificação de identidade. Não há pagamentos nem contratação garantida. Use dados de teste.</p>
          {feedback && !selected && <p role="status" className="mb-4 rounded-lg bg-teal-50 p-3 text-teal-900">{feedback}</p>}
          {loading ? <p>Buscando profissionais...</p> : error ? <p role="alert" className="text-red-700">{error}</p> : results.length === 0 ? <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600">Nenhum profissional cadastrado nesta busca. Experimente outra cidade ou categoria.</p> :
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {results.map((item) => <article key={item.id} className={"flex flex-col rounded-2xl border bg-white p-5 shadow-sm " + (item.sponsored ? "border-teal-600" : "border-slate-200")}>
                <p className="mb-3 text-xs font-semibold text-slate-600">{item.sponsored ? "Patrocinado — teste" : "Perfil cadastrado"}</p>
                <div className="flex items-center gap-3">
                  <MarketplaceAvatar profileId={item.id} name={item.displayName} size="h-12 w-12"/>
                  <div><h3 className="font-bold">{item.displayName}</h3><p className="text-sm text-slate-600">{item.category}</p></div>
                </div>
                <p className="mt-4 text-sm text-slate-700">{item.city} · {item.state}</p>
                <p className="mt-2 flex-1 text-sm text-slate-600">{item.description}</p>
                <button type="button" onClick={()=>{setStats(null);setStatsError(false);setViewProfile(item);}} className="mt-5 rounded-lg border border-teal-700 p-3 text-center text-sm font-bold text-teal-800 hover:bg-teal-50">Ver perfil profissional</button>
                <button type="button" onClick={()=>{setSelected(item);setFeedback("");}} className="mt-5 rounded-lg bg-teal-700 p-3 text-center text-sm font-bold text-white">Solicitar orçamento</button>
                {item.whatsapp && <a target="_blank" rel="noopener noreferrer" href={"https://wa.me/55"+item.whatsapp} className="mt-3 text-center text-sm font-semibold text-teal-800">WhatsApp do profissional</a>}
              </article>)}
            </div>}
          <div className="mt-5 flex gap-3">{offset>0 && <button type="button" onClick={()=>setOffset(v=>Math.max(0,v-24))} className="rounded border px-4 py-2">Anterior</button>}{hasMore && <button type="button" onClick={()=>setOffset(v=>v+24)} className="rounded border px-4 py-2">Próxima página</button>}</div>
        </section>
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-teal-900 p-6 text-white">
          <div><h2 className="text-xl font-bold">Você presta serviços?</h2><p className="mt-2 text-sm text-teal-100">Conheça o painel de gestão da ServProx. Crie sua conta e publique um perfil de teste.</p></div>
          <Link href="/cadastro" className="rounded-lg bg-white px-5 py-3 text-sm font-bold text-teal-900 no-underline">Cadastrar meu serviço</Link>
        </section>
      </div>
      {viewProfile && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
        <section role="dialog" aria-modal="true" aria-label="Perfil profissional" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
          <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><MarketplaceAvatar profileId={viewProfile.id} name={viewProfile.displayName}/><div><h2 className="text-2xl font-bold">{viewProfile.displayName}</h2><p className="text-sm text-slate-600">{viewProfile.category} · {viewProfile.city} / {viewProfile.state}</p></div></div><button type="button" onClick={()=>setViewProfile(null)} className="rounded border px-3 py-2">Fechar</button></div>
          <p className="mt-4 text-xs text-slate-600">Perfil cadastrado pelo profissional. Identidade ainda não verificada.</p>
          {stats ? <div className="mt-5 grid grid-cols-2 gap-3"><div className="rounded-xl bg-teal-50 p-4"><p className="text-2xl font-bold text-teal-800">{stats.completed}</p><p className="text-sm">Serviços concluídos</p></div><div className="rounded-xl bg-slate-100 p-4"><p className="text-2xl font-bold">{stats.inProgress}</p><p className="text-sm">Em andamento</p></div><p className="col-span-2 text-xs text-slate-600">Registros da empresa no sistema; não representam contratações verificadas pelo marketplace.</p></div> : <p className="mt-4 text-sm text-slate-600" role="status">{statsError?"Indicadores indisponíveis.":"Carregando indicadores..."}</p>}
          <div className="mt-5 space-y-4">
            <section className="rounded-xl border border-slate-200 p-4"><h3 className="font-bold">Sobre o profissional</h3><p className="mt-2 whitespace-pre-wrap break-words text-sm">{viewProfile.description}</p></section>
            <section className="rounded-xl border border-slate-200 p-4"><h3 className="font-bold">Portfólio de trabalhos</h3><p className="mt-2 text-sm text-slate-600">A publicação de trabalhos autorizados ainda não está disponível.</p></section>
            <section className="rounded-xl border border-slate-200 p-4"><h3 className="font-bold">Avaliações verificadas</h3><p className="mt-2 text-sm text-slate-600">{stats?.reviewCount ? `${stats.average.toLocaleString("pt-BR",{minimumFractionDigits:1,maximumFractionDigits:1})} de 5 estrelas · ${stats.reviewCount} avaliação(ões) de serviços contratados pelo Servprox` : "Nenhuma avaliação de contratação disponível."}</p></section>
            <section className="rounded-xl border border-slate-200 p-4"><h3 className="font-bold">Serviços em andamento</h3><p className="mt-2 text-sm text-slate-600">O acompanhamento individual será reservado aos clientes responsáveis pela contratação. Nenhum dado privado é exibido neste perfil.</p></section>
          </div>
          <button type="button" onClick={()=>{setSelected(viewProfile);setViewProfile(null);setFeedback("");}} className="mt-5 w-full rounded-lg bg-teal-700 p-3 font-bold text-white">Solicitar orçamento</button>
        </section>
      </div>}
      {selected && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"><section role="dialog" aria-modal="true" aria-label="Solicitar orçamento" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
        <div className="flex items-start justify-between gap-3"><h2 className="text-xl font-bold">Orçamento para {selected.displayName}</h2><button type="button" disabled={sending} onClick={()=>{setSelected(null);setFeedback("");}} className="rounded border px-3 py-1">Fechar</button></div>
        <form onSubmit={sendQuote} className="mt-4 space-y-4">
          {consumer?<div className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900"><p>Você está conectado como {consumer.name}. O pedido será vinculado à sua conta se a sessão estiver ativa.</p><button type="button" className="mt-2 font-semibold underline" onClick={()=>{setCustomerName(consumer.name);setContact(consumer.email);}}>Usar meu nome e e-mail</button></div>:<p className="text-sm text-slate-600">Você pode solicitar sem conta ou <Link href="/cliente" className="font-semibold underline">entrar na área do cliente</Link> para acompanhar seus pedidos.</p>}
          <label className="block text-sm font-semibold">Seu nome<input required minLength={2} maxLength={100} value={customerName} onChange={e=>setCustomerName(e.target.value)} className="mt-1 block w-full rounded-lg border p-3"/></label>
          <label className="block text-sm font-semibold">Telefone ou e-mail<input required minLength={5} maxLength={120} value={contact} onChange={e=>setContact(e.target.value)} className="mt-1 block w-full rounded-lg border p-3"/></label>
          <label className="block text-sm font-semibold">O que você precisa?<textarea required minLength={10} maxLength={1500} value={message} onChange={e=>setMessage(e.target.value)} className="mt-1 block w-full rounded-lg border p-3" rows={4}/></label>
          <label className="flex items-start gap-2 text-sm"><input type="checkbox" required checked={consent} onChange={e=>setConsent(e.target.checked)}/> Autorizo o envio destes dados ao profissional selecionado para responder ao orçamento.</label>
          {feedback && <p role="alert" className="text-sm text-red-700">{feedback}</p>}
          <button disabled={sending||!consent} className="w-full rounded-lg bg-teal-700 p-3 font-bold text-white disabled:opacity-50">{sending?"Enviando...":"Enviar solicitação"}</button>
        </form></section></div>}
      <footer className="border-t border-slate-200 px-5 py-6 text-center text-xs text-slate-600">ServProx · Versão de testes · Base OpenFieldPro · <a className="underline" href="https://github.com/yagoirlon/Servprox">Código-fonte (AGPL-3.0)</a></footer>
    </main>
  );
}
