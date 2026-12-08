"use client";

import Link from "next/link";
import { ServProxLogo } from "@/components/servprox-logo";
import {MarketplaceAvatar} from "@/components/marketplace-avatar";
import { useEffect, useRef, useState } from "react";
import { categories, categoryGroups, popularCategories, marketplaceStates } from "@ofp/shared";
import { marketplaceRequest, type PublicProfile } from "@/lib/marketplace-api";

const heroSlides = [
  { image: "/servprox-hero-tecnica.svg", label: "Profissional de reformas sorrindo", position: "72% 25%", duration: 6500 },
  { image: "/servprox-hero-oficina.svg", label: "Técnico sorrindo na oficina", position: "64% 35%", duration: 6500 },
  { image: "/servprox-hero-equipe.svg", label: "Profissionais da construção sorrindo", position: "60% 25%", duration: 6500 },
  { image: "/servprox-hero-poster.svg?v=2", label: "Profissional trabalhando na oficina", position: "center 42%", duration: 11000 },
];
const videoSlide = heroSlides.length - 1;

export default function PublicServicesPage() {
  const [activeSlide, setActiveSlide] = useState(0);
  const [videoMounted, setVideoMounted] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [motionEnabled, setMotionEnabled] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [videoFallback, setVideoFallback] = useState(false);
  const heroVideo = process.env.NEXT_PUBLIC_SERVPROX_HERO_VIDEO || (videoFallback
    ? "https://videos.pexels.com/video-files/8986894/8986894-hd_1280_720_30fps.mp4"
    : "https://videos.pexels.com/video-files/8986894/8986894-hd_1920_1080_30fps.mp4");
  function handleVideoError() {
    setVideoReady(false);
    if (!process.env.NEXT_PUBLIC_SERVPROX_HERO_VIDEO && !videoFallback) setVideoFallback(true);
    else setVideoFailed(true);
  }
  useEffect(() => {
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setMotionEnabled(!preference.matches);
    update();
    preference.addEventListener("change", update);
    return () => preference.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!motionEnabled) return;
    const timer = window.setTimeout(() => setActiveSlide(value => (value + 1) % heroSlides.length), heroSlides[activeSlide].duration);
    return () => window.clearTimeout(timer);
  }, [activeSlide, motionEnabled]);
  useEffect(() => {
    if (motionEnabled && activeSlide === videoSlide && !videoFailed) setVideoMounted(true);
  }, [activeSlide, motionEnabled, videoFailed]);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (motionEnabled && activeSlide === videoSlide) void video.play().catch(() => {});
    else video.pause();
  }, [activeSlide, motionEnabled, videoMounted, heroVideo, videoFailed]);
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
  const [stats,setStats]=useState<{completed:number;inProgress:number;average:number;reviewCount:number;verified?:boolean}|null>(null);
  const [statsError,setStatsError]=useState(false);
  useEffect(()=>{
    if(!viewProfile)return;
    let active=true;
    marketplaceRequest<{completed:number;inProgress:number;average:number;reviewCount:number;verified?:boolean}>("/marketplace/profiles/"+encodeURIComponent(viewProfile.id)+"/statistics").then(value=>{if(active)setStats(value);}).catch(()=>{if(active)setStatsError(true);});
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
    <main className="sp-public min-h-screen bg-[#f7f9f7] text-slate-900">
      <section className="sp-hero relative isolate overflow-hidden bg-[#102c2a] text-white">
        <div aria-hidden="true" className="sp-hero-photo absolute inset-0 -z-10">
          {heroSlides.map((slide, index) => (
            <div key={slide.image} className={"sp-hero-slide" + (activeSlide === index ? " sp-hero-slide-active" : "")} style={{backgroundImage: `url("${slide.image}")`, backgroundPosition: slide.position}}/>
          ))}
          {videoMounted && !videoFailed && <video ref={videoRef} className={"sp-hero-video sp-hero-slide" + (activeSlide === videoSlide && videoReady ? " sp-hero-slide-active" : "")} key={heroVideo} src={heroVideo} loop muted playsInline preload="metadata" poster="/servprox-hero-poster.svg?v=2" onLoadedData={() => setVideoReady(true)} onError={handleVideoError}/>} 
        </div>
        <header className="relative mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-5 md:py-7">
          <Link href="/servicos" className="flex shrink-0 items-center gap-3 text-white no-underline hover:no-underline">
            <ServProxLogo variant="dark" size="large" />
          </Link>
          <nav aria-label="Navegação principal" className="flex flex-wrap items-center gap-x-6 gap-y-3 text-sm font-semibold">
            <a href="#categorias" className="text-white/90 hover:text-white">Serviços</a>
            <a href="#como-funciona" className="text-white/90 hover:text-white">Como funciona</a>
            <Link href="/cliente" className="text-white/90 hover:text-white">Minha conta</Link>
            <Link href="/marketplace" className="text-white/90 hover:text-white">Área profissional</Link>
            <Link href="/cadastro" className="rounded-xl bg-[#b8f1c9] px-4 py-3 text-[#123b31] no-underline hover:bg-white hover:no-underline">Cadastrar serviço ↗</Link>
          </nav>
        </header>
        <div className="mx-auto max-w-7xl px-5 pt-16 pb-28 md:pt-28 md:pb-36 lg:pt-36 lg:pb-44">
          <div className="max-w-3xl">
            <p className="mb-6 flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#b8f1c9]"><span className="h-2 w-2 rounded-full bg-[#b8f1c9]"/> Serviços e manutenção perto de você</p>
            <h1 className="text-[clamp(2.75rem,6.5vw,5.8rem)] leading-[0.99] font-black tracking-[-0.055em]">Seu próximo <br className="hidden sm:block"/>serviço começa <br className="hidden sm:block"/><span className="text-[#b8f1c9]">aqui.</span></h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/85 md:text-xl">Encontre profissionais perto de você, solicite orçamentos e acompanhe cada etapa do seu serviço. Tudo em um só lugar.</p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#buscar" className="rounded-xl bg-[#b8f1c9] px-6 py-4 font-bold text-[#123b31] no-underline hover:bg-white hover:no-underline">Encontrar profissionais <span aria-hidden="true">→</span></a>
              <Link href="/cadastro" className="rounded-xl border border-white/50 bg-white/10 px-6 py-4 font-bold text-white no-underline hover:bg-white/20 hover:no-underline">Sou profissional</Link>
            </div>
          </div>
        </div>
        <div className="absolute right-5 bottom-16 flex items-center gap-3 rounded-full border border-white/35 bg-black/40 px-3 py-1.5 text-white" aria-label="Controle de imagens de fundo">
          <div className="flex items-center gap-1">
            {heroSlides.map((slide, index) => <button key={slide.image} type="button" onClick={() => setActiveSlide(index)} aria-label={slide.label} aria-pressed={activeSlide === index} className="grid h-7 w-7 place-items-center rounded-full"><span aria-hidden="true" className={"block h-2.5 rounded-full transition-all " + (activeSlide === index ? "w-5 bg-[#b8f1c9]" : "w-2.5 bg-white/65")}/></button>)}
          </div>
          <button type="button" onClick={() => setMotionEnabled(v => !v)} aria-label={motionEnabled ? "Pausar rotação de fundo" : "Reproduzir rotação de fundo"} className="rounded-full px-2 py-1 text-xs font-semibold hover:bg-white/15">{motionEnabled ? "Ⅱ Pausar" : "▷ Reproduzir"}</button>
        </div>
      </section>
      <div id="buscar" className="relative z-10 mx-auto -mt-12 max-w-7xl scroll-mt-5 px-5">
        <section aria-label="Busca de profissionais" className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xl shadow-slate-900/10 md:p-7">
          <p className="mb-4 text-lg font-extrabold tracking-tight text-slate-900">O que podemos resolver para você?</p>
          <form className="grid gap-3 sm:grid-cols-[1.2fr_1fr_90px_auto]" onSubmit={(event) => { event.preventDefault(); setOffset(0); setSearch({ category, city, state:uf }); document.getElementById("profissionais")?.scrollIntoView({block:"start"}); }}>
            <label className="text-sm font-semibold text-slate-700">Qual serviço?
              <select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900">
                <option value="">Todos os serviços</option>
                {categoryGroups.map((group) => <optgroup key={group.name} label={group.name}>{group.items.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}</optgroup>)}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-600">Em qual cidade?
              <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Ex.: Teresina" className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-3 text-sm text-slate-900" />
            </label>
            <label className="text-xs font-bold text-slate-600">UF<select value={uf} onChange={e=>setUf(e.target.value)} className="mt-1 block w-full rounded-xl border border-slate-200 bg-slate-50 px-2 py-3 text-sm"><option value="">Todas</option>{marketplaceStates.map(s=><option key={s}>{s}</option>)}</select></label>
            <button type="submit" className="self-end rounded-xl bg-teal-700 px-6 py-3 font-bold text-white hover:bg-teal-800">Buscar profissionais</button>
          </form>
        </section>
      </div>
      {trackingToken&&<section role="status" className="mx-auto my-4 max-w-6xl rounded-xl border border-teal-200 bg-teal-50 p-4"><p className="font-bold">Solicitação enviada!</p><p className="text-sm">{linked?"Seu pedido foi vinculado à sua conta e está disponível em Meus serviços.":"Guarde o link privado de acompanhamento ou vincule o pedido à sua conta de cliente."}</p><div className="mt-2 flex flex-wrap gap-4"><Link className="font-semibold underline" href={"/acompanhar#"+trackingToken}>Acompanhar solicitação</Link><Link className="font-semibold underline" href="/cliente">Meus serviços</Link></div></section>}
      <div className="mx-auto max-w-7xl space-y-16 px-5 py-14 md:py-20">
        <section id="categorias" className="scroll-mt-6" aria-labelledby="categories-heading">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div><p className="mb-2 text-xs font-bold uppercase tracking-widest text-teal-700">Encontre por especialidade</p><h2 id="categories-heading" className="text-3xl font-black tracking-tight md:text-4xl">{showAllCategories ? "Todas as categorias" : "Qual serviço você precisa?"}</h2><p className="mt-2 text-slate-600">Explore as categorias e encontre quem pode ajudar.</p></div>
            <button type="button" aria-expanded={showAllCategories} aria-controls="category-cards" onClick={() => setShowAllCategories((value) => !value)} className="rounded-lg border border-teal-700 px-3 py-2 text-sm font-semibold text-teal-800 hover:bg-teal-50">{showAllCategories ? "Mostrar menos" : "Ver todas (" + categories.length + ")"}</button>
          </div>
          <div id="category-cards" className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {(showAllCategories ? categories : popularCategories).map((item) => (
              <button key={item.name} type="button" aria-pressed={search.category === item.name} onClick={() => {setCategory(item.name); setOffset(0); setSearch({ category: item.name, city, state:uf }); document.getElementById("profissionais")?.scrollIntoView({block:"start"});}} className={"group rounded-2xl border bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-teal-700 hover:shadow-md " + (search.category === item.name ? "border-teal-700 ring-1 ring-teal-700" : "border-slate-200")}>
                <span aria-hidden="true" className="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-teal-50 text-2xl font-bold text-teal-800">{item.icon}</span>
                <span className="flex items-start justify-between gap-2 text-sm font-bold">{item.name}<span aria-hidden="true" className="text-teal-700 transition group-hover:translate-x-1">↗</span></span>
              </button>
            ))}
          </div>
        </section>
        <section id="profissionais" className="scroll-mt-6" aria-labelledby="results-heading">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div><p className="mb-2 text-xs font-bold uppercase tracking-widest text-teal-700">Perto de você</p><h2 id="results-heading" className="text-3xl font-black tracking-tight">Profissionais disponíveis</h2><p className="mt-1 text-sm text-slate-600" aria-live="polite">{results.length} {results.length === 1 ? "profissional" : "profissionais"} nesta página{search.city.trim() ? " em " + search.city : ""}</p></div>
            <button type="button" className="text-sm font-semibold text-teal-800 underline" onClick={() => { setCategory(""); setCity(""); setUf(""); setOffset(0); setSearch({category:"",city:"",state:""}); }}>Limpar filtros</button>
          </div>
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Beta local: o selo de perfil analisado indica revisão comercial, não verificação de identidade ou garantia de contratação. Não há pagamentos reais. Use dados de teste.</p>
          {feedback && !selected && <p role="status" className="mb-4 rounded-lg bg-teal-50 p-3 text-teal-900">{feedback}</p>}
          {loading ? <p>Buscando profissionais...</p> : error ? <p role="alert" className="text-red-700">{error}</p> : results.length === 0 ? <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600">Nenhum profissional cadastrado nesta busca. Experimente outra cidade ou categoria.</p> :
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {results.map((item) => <article key={item.id} className={"flex min-w-0 flex-col rounded-2xl border bg-white p-6 shadow-sm transition hover:border-teal-600 hover:shadow-md " + (item.sponsored ? "border-teal-600" : "border-slate-200")}>
                <div className="mb-4 flex flex-wrap gap-2"><span className="self-start rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">{item.sponsored ? "Patrocinado — teste" : "Perfil cadastrado"}</span>{item.verified===true&&<span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800" title="Perfil comercial analisado; identidade não verificada">✓ Perfil analisado</span>}</div>
                <div className="flex items-center gap-3">
                  <MarketplaceAvatar profileId={item.id} name={item.displayName} size="h-14 w-14"/>
                  <div><h3 className="font-bold">{item.displayName}</h3><p className="text-sm text-slate-600">{item.category}</p></div>
                </div>
                <p className="mt-4 text-sm text-slate-700">{item.city} · {item.state}</p>
                <p className="mt-2 flex-1 break-words text-sm leading-relaxed text-slate-600">{item.description}</p>
                <button type="button" onClick={()=>{setStats(null);setStatsError(false);setViewProfile(item);}} className="mt-5 rounded-xl border border-teal-700 p-3 text-center text-sm font-bold text-teal-800 hover:bg-teal-50">Ver perfil profissional</button>
                <button type="button" onClick={()=>{setSelected(item);setFeedback("");}} className="mt-2 rounded-xl bg-teal-700 p-3 text-center text-sm font-bold text-white">Solicitar orçamento</button>
                {item.whatsapp && <a target="_blank" rel="noopener noreferrer" href={"https://wa.me/55"+item.whatsapp} className="mt-3 text-center text-sm font-semibold text-teal-800">WhatsApp do profissional</a>}
              </article>)}
            </div>}
          <div className="mt-5 flex gap-3">{offset>0 && <button type="button" onClick={()=>setOffset(v=>Math.max(0,v-24))} className="rounded border px-4 py-2">Anterior</button>}{hasMore && <button type="button" onClick={()=>setOffset(v=>v+24)} className="rounded border px-4 py-2">Próxima página</button>}</div>
        </section>
        <section id="como-funciona" className="scroll-mt-6">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-teal-700">Do pedido à conclusão</p>
          <h2 className="text-3xl font-black tracking-tight md:text-4xl">Simples em todas as etapas.</h2>
          <div className="mt-7 grid gap-4 md:grid-cols-3">
            {[
              ["01", "Encontre", "Escolha a especialidade, sua cidade e consulte os perfis dos profissionais."],
              ["02", "Solicite um orçamento", "Explique o que você precisa e receba uma proposta do prestador."],
              ["03", "Acompanhe o serviço", "Acesse seus pedidos, propostas e atualizações na área do cliente."],
            ].map(([number, title, description]) => <article key={number} className="rounded-2xl border border-slate-200 bg-white p-6"><span className="mb-5 grid h-12 w-12 place-items-center rounded-full bg-teal-50 font-black text-teal-800">{number}</span><h3 className="text-xl font-extrabold">{title}</h3><p className="mt-2 text-sm leading-relaxed text-slate-600">{description}</p></article>)}
          </div>
        </section>
        <section className="flex flex-wrap items-center justify-between gap-6 rounded-3xl bg-[#133c35] p-8 text-white md:p-12">
          <div><p className="mb-2 text-xs font-bold uppercase tracking-widest text-[#b8f1c9]">Para profissionais</p><h2 className="text-3xl font-black tracking-tight">Faça seu negócio ir mais longe.</h2><p className="mt-2 text-sm text-teal-100">Organize serviços e orçamentos, acompanhe atendimentos e divulgue seu trabalho com a ServProx.</p></div>
          <Link href="/cadastro" className="rounded-xl bg-[#b8f1c9] px-6 py-4 text-sm font-bold text-[#123b31] no-underline">Cadastrar meu serviço</Link>
        </section>
      </div>
      {viewProfile && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
        <section role="dialog" aria-modal="true" aria-label="Perfil profissional" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 text-slate-900 shadow-xl">
          <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-3"><MarketplaceAvatar profileId={viewProfile.id} name={viewProfile.displayName}/><div><h2 className="text-2xl font-bold">{viewProfile.displayName}</h2><p className="text-sm text-slate-600">{viewProfile.category} · {viewProfile.city} / {viewProfile.state}</p></div></div><button type="button" onClick={()=>setViewProfile(null)} className="rounded border px-3 py-2">Fechar</button></div>
          {stats?.verified===true&&<p className="mt-4 inline-block rounded-full bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800">✓ Perfil comercial analisado</p>}<p className="mt-3 text-xs text-slate-600">{stats?.verified===true?"A equipe revisou os dados comerciais publicados. Não é verificação de identidade nem garantia de qualidade.":"Perfil cadastrado pelo profissional. Identidade ainda não verificada."}</p>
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
      <footer className="border-t border-slate-200 bg-white px-5 py-8 text-center text-xs text-slate-600">ServProx · Versão de testes · Base OpenFieldPro · <a className="underline" href="https://github.com/yagoirlon/Servprox">Código-fonte (AGPL-3.0)</a><p className="mt-2">Fotos e vídeo ilustrativos: <a className="underline" href="https://www.pexels.com/photo/handywoman-holding-a-drill-8487400/">Kindel Media</a>, <a className="underline" href="https://www.pexels.com/photo/happy-elderly-worker-smiling-in-workshop-3846508/">Andrea Piacquadio</a>, <a className="underline" href="https://www.pexels.com/photo/a-man-with-yellow-hardhat-smiling-at-a-woman-with-ppe-8961068/">Mikael Blomkvist</a> e <a className="underline" href="https://www.pexels.com/video/mechanic-working-on-an-engine-in-a-smokey-garage-8986894/">Artem Podrez</a> / Pexels. Não representam prestadores cadastrados na plataforma.</p></footer>
    </main>
  );
}
