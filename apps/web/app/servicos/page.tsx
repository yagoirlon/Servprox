"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

const categories = [
  { name: "Ar-condicionado", icon: "❄" },
  { name: "Eletricista", icon: "ϟ" },
  { name: "Encanador", icon: "♧" },
  { name: "Pintor", icon: "▧" },
  { name: "Montagem de móveis", icon: "▤" },
];

// Local demonstration only: replace with moderated public profiles from the API.
const examples = [
  { id: 1, name: "Profissional exemplo A", category: "Ar-condicionado", city: "Teresina", state: "PI", detail: "Instalação, limpeza e manutenção.", sponsored: true },
  { id: 2, name: "Profissional exemplo B", category: "Ar-condicionado", city: "Teresina", state: "PI", detail: "Manutenção preventiva e corretiva.", sponsored: false },
  { id: 3, name: "Profissional exemplo C", category: "Eletricista", city: "Teresina", state: "PI", detail: "Instalações e reparos elétricos.", sponsored: false },
  { id: 4, name: "Profissional exemplo D", category: "Encanador", city: "Teresina", state: "PI", detail: "Reparos hidráulicos residenciais.", sponsored: false },
  { id: 5, name: "Profissional exemplo E", category: "Pintor", city: "Teresina", state: "PI", detail: "Pintura residencial e comercial.", sponsored: false },
  { id: 6, name: "Profissional exemplo F", category: "Montagem de móveis", city: "Teresina", state: "PI", detail: "Montagem e desmontagem de móveis.", sponsored: false },
];

const normalize = (value: string) => value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export default function PublicServicesPage() {
  const [category, setCategory] = useState("");
  const [city, setCity] = useState("Teresina");
  const [search, setSearch] = useState({ category: "", city: "Teresina" });
  const results = useMemo(() => examples.filter((item) =>
    (!search.category || item.category === search.category) &&
    (!search.city.trim() || normalize(item.city + " " + item.state).includes(normalize(search.city)))
  ).sort((a, b) => Number(b.sponsored) - Number(a.sponsored) || a.id - b.id), [search]);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <Link href="/servicos" className="flex items-center gap-3 text-slate-900 no-underline">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-teal-700 font-black text-white">SP</span>
            <span className="text-xl font-black tracking-tight">Serv<span className="text-teal-700">Prox</span></span>
          </Link>
          <Link href="/login" className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-800 no-underline hover:bg-slate-100">Área do profissional</Link>
        </div>
      </header>
      <section className="bg-slate-900 text-white">
        <div className="mx-auto max-w-6xl px-5 py-12 md:py-20">
          <p className="mb-4 text-xs font-bold uppercase tracking-widest text-teal-300">Serviços perto de você</p>
          <h1 className="max-w-3xl text-4xl font-black tracking-tight md:text-6xl">Encontre o profissional certo para o seu serviço.</h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">Pesquise por especialidade e cidade. Conheça a proposta da ServProx para conectar clientes e prestadores.</p>
          <form className="mt-8 grid gap-3 rounded-2xl bg-white p-4 text-slate-900 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(event) => { event.preventDefault(); setSearch({ category, city }); }}>
            <label className="text-xs font-bold text-slate-600">Qual serviço?
              <select value={category} onChange={(event) => setCategory(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900">
                <option value="">Todos os serviços</option>
                {categories.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
              </select>
            </label>
            <label className="text-xs font-bold text-slate-600">Em qual cidade?
              <input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Ex.: Teresina" className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-3 text-sm text-slate-900" />
            </label>
            <button type="submit" className="self-end rounded-lg bg-teal-700 px-6 py-3 font-bold text-white hover:bg-teal-800">Buscar profissionais</button>
          </form>
        </div>
      </section>
      <div className="mx-auto max-w-6xl space-y-10 px-5 py-10">
        <section aria-labelledby="categories-heading">
          <h2 id="categories-heading" className="mb-4 text-xl font-bold">Categorias populares</h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {categories.map((item) => (
              <button key={item.name} type="button" aria-pressed={search.category === item.name} onClick={() => {setCategory(item.name); setSearch({ category: item.name, city });}} className={"rounded-xl border bg-white p-4 text-left hover:border-teal-700 " + (search.category === item.name ? "border-teal-700 ring-1 ring-teal-700" : "border-slate-200")}>
                <span aria-hidden="true" className="mb-3 grid h-9 w-9 place-items-center rounded-lg bg-teal-50 text-xl font-bold text-teal-800">{item.icon}</span>
                <span className="text-sm font-bold">{item.name}</span>
              </button>
            ))}
          </div>
        </section>
        <section aria-labelledby="results-heading">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div><h2 id="results-heading" className="text-2xl font-bold">Profissionais</h2><p className="mt-1 text-sm text-slate-600" aria-live="polite">{results.length} exemplos encontrados{search.city.trim() ? " em " + search.city : ""}</p></div>
            <button type="button" className="text-sm font-semibold text-teal-800 underline" onClick={() => { setCategory(""); setCity(""); setSearch({category:"",city:""}); }}>Limpar filtros</button>
          </div>
          <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">Ambiente de demonstração: todos os perfis são fictícios. O destaque patrocinado simula a futura publicidade. Não há contratação nem cobrança disponível.</p>
          {results.length === 0 ? <p className="rounded-xl border border-slate-200 bg-white p-8 text-center text-slate-600">Nenhum exemplo corresponde à busca. Experimente outra categoria ou cidade.</p> :
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {results.map((item) => <article key={item.id} className={"flex flex-col rounded-2xl border bg-white p-5 shadow-sm " + (item.sponsored ? "border-teal-600" : "border-slate-200")}>
                <p className="mb-3 text-xs font-semibold text-slate-600">{item.sponsored ? "Patrocinado — demonstração" : "Perfil de demonstração"}</p>
                <div className="flex items-center gap-3">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-slate-100 font-bold text-teal-800">SP</span>
                  <div><h3 className="font-bold">{item.name}</h3><p className="text-sm text-slate-600">{item.category}</p></div>
                </div>
                <p className="mt-4 text-sm text-slate-700">{item.city} · {item.state}</p>
                <p className="mt-2 flex-1 text-sm text-slate-600">{item.detail}</p>
                <p className="mt-5 rounded-lg bg-slate-100 p-3 text-center text-xs font-medium text-slate-600">Orçamentos indisponíveis neste teste</p>
              </article>)}
            </div>}
        </section>
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-teal-900 p-6 text-white">
          <div><h2 className="text-xl font-bold">Você presta serviços?</h2><p className="mt-2 text-sm text-teal-100">Conheça o painel de gestão da ServProx. O cadastro público será disponibilizado após os testes.</p></div>
          <Link href="/login" className="rounded-lg bg-white px-5 py-3 text-sm font-bold text-teal-900 no-underline">Acessar painel de gestão</Link>
        </section>
      </div>
      <footer className="border-t border-slate-200 px-5 py-6 text-center text-xs text-slate-600">ServProx · Versão de testes · Base OpenFieldPro · <a className="underline" href="https://github.com/yagoirlon/Servprox">Código-fonte (AGPL-3.0)</a></footer>
    </main>
  );
}
