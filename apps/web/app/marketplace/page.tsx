"use client";
import Link from "next/link";
import {api} from "@/lib/api";
import {MarketplaceAvatar,organizationLogoUrl} from "@/components/marketplace-avatar";
import {MarketplaceCustomerHistory} from "@/components/marketplace-customer-history";
import {MarketplaceChat} from "@/components/marketplace-chat";
import {MarketplaceVerificationPanel,MarketplaceVerificationAdmin} from "@/components/marketplace-verification";
import {useCallback,useEffect,useState} from "react";
import {categoryGroups,marketplaceStates,marketplacePlans} from "@ofp/shared";
import {marketplaceRequest,MarketplaceError,money,type MarketplaceAccount,type ProfileInput,type Profile,type Lead} from "@/lib/marketplace-api";

const initial:ProfileInput={displayName:"",category:"Ar-condicionado",city:"Teresina",state:"PI",description:"",whatsapp:"",published:false};
const field="mt-1 block w-full rounded-lg border border-border bg-surface-50 p-3 text-sm text-fg";
const primary="rounded-lg bg-teal-700 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50";
const secondary="rounded-lg border border-border bg-surface-50 px-3 py-2 text-sm font-semibold text-fg disabled:opacity-50";
const statusLabels:Record<string,string>={new:"Novo",contacted:"Em negociação",closed:"Recusado / encerrado",quoted:"Aguardando aprovação",approved:"Aprovado",declined:"Recusado pelo cliente",pending:"Aguardando análise",test_active:"Destaque de teste",cancelled:"Cancelado"};
type AdminData={profiles:Profile[];campaigns:{id:string;displayName:string;category:string;days:number;priceCents:number;status:string}[]};
export default function MarketplaceDashboard(){
 const [logo,setLogo]=useState<string|null>(null);
 const [account,setAccount]=useState<MarketplaceAccount|null>(null);
 const [profile,setProfile]=useState<ProfileInput>(initial);
 const [admin,setAdmin]=useState<AdminData|null>(null);
 const [tab,setTab]=useState("profile");
 const [proposal,setProposal]=useState<{id:string;title:string;description:string;price:string;date:string}|null>(null);
 const [chatId,setChatId]=useState<string|null>(null);
 const [customerId,setCustomerId]=useState<string|null>(null);
 const [share,setShare]=useState<{id:string;url:string}|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [unauthorized,setUnauthorized]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const load=useCallback(async(resetForm=false)=>{
   const data=await marketplaceRequest<MarketplaceAccount>("/marketplace/me");
   setAccount(data);setUnauthorized(false);
   if(resetForm){try{const org=await api.org();setLogo(org.logoUrl?organizationLogoUrl(org.id,org.logoUrl):null);}catch{setLogo(null);}}
   if(resetForm&&data.profile){const {displayName,category,city,state,description,whatsapp,published}=data.profile;setProfile({displayName,category,city,state,description,whatsapp,published});}
   if(data.isTestAdmin)setAdmin(await marketplaceRequest<AdminData>("/marketplace/test-admin"));else setAdmin(null);
 },[]);
 useEffect(()=>{load(true).catch(e=>{setUnauthorized(e instanceof MarketplaceError&&e.status===401);setError(e instanceof Error?e.message:"Não foi possível carregar.");}).finally(()=>setLoading(false));},[load]);
 function change<K extends keyof ProfileInput>(key:K,value:ProfileInput[K]){setProfile(previous=>({...previous,[key]:value}));}
 async function action(fn:()=>Promise<unknown>,success:string,reset=false){if(busy)return;setBusy(true);setNotice("");setError("");try{await fn();await load(reset);setNotice(success);}catch(e){setError(e instanceof Error?e.message:"Não foi possível concluir.");}finally{setBusy(false);}}
 const current=account?.profile;
 const isPublic=!!current?.published&&!current.blocked;
 const newLeads=account?.leads.filter(l=>l.status==="new").length??0;
 const active=account?.campaigns.some(c=>c.status==="pending"||(c.status==="test_active"&&!!c.endsAt&&new Date(c.endsAt)>new Date()))??false;
 if(loading)return <p className="p-6">Carregando seu marketplace...</p>;
 if(!account)return <div className="rounded-xl border border-border bg-surface-50 p-6"><h1 className="text-xl font-bold">Área do profissional</h1><p className="my-3 text-sm" role="alert">{error}</p>{unauthorized?<div className="flex gap-3"><Link href="/login">Entrar na conta</Link><Link href="/cadastro">Criar conta</Link></div>:<button className={secondary} onClick={()=>{setLoading(true);load(true).catch(e=>setError(String(e))).finally(()=>setLoading(false));}}>Tentar novamente</button>}</div>;
 return <div className="space-y-6">
  <header className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-bold uppercase tracking-widest text-teal-700">ServProx Marketplace</p><h1 className="mt-1 text-3xl font-black tracking-tight">Meu negócio</h1><p className="mt-2 text-sm text-fg-muted">Encontre novos clientes, publique seu serviço e gerencie suas oportunidades.</p></div><Link href="/servicos" className={secondary}>Ver marketplace público →</Link></header>
  <div className="grid gap-3 sm:grid-cols-3">{[["Perfil",current?.blocked?"Bloqueado":isPublic?"Publicado":"Não publicado"],["Novos pedidos",String(newLeads)],["Campanhas",String(account.campaigns.length)]].map(([label,value])=><div key={label} className="rounded-xl border border-border bg-surface-50 p-5"><p className="text-xs font-semibold text-fg-muted">{label}</p><p className="mt-2 text-xl font-black">{value}</p></div>)}</div>
  <p className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-sm">Beta local: use dados fictícios. A análise comercial não equivale a verificação de identidade. Não há cobrança real nem garantia de contratação.</p>
  {account.currency==="USD"&&<p role="alert" className="rounded-lg border border-amber-400/40 bg-amber-500/10 p-3 text-sm">A moeda contábil desta instalação é USD. Propostas em reais não podem ser aprovadas até o administrador configurar BRL no servidor. Não altere a moeda de um banco financeiro sem conferir os valores históricos.</p>}
  <nav aria-label="Marketplace" className="flex flex-wrap gap-2">{[["profile","Meu perfil"],["leads","Pedidos de orçamento ("+newLeads+")"],["verification","Verificação profissional"],["ads","ServProx Ads"],...(account.isVerificationAdmin?[["verification-admin","Fila de verificação"]]:[]),...(account.isTestAdmin?[["admin","Admin de testes"]]:[])].map(([key,label])=><button key={key} type="button" aria-pressed={tab===key} onClick={()=>setTab(key)} className={tab===key?primary:secondary}>{label}</button>)}<button disabled={busy} className={secondary} onClick={()=>void action(()=>Promise.resolve(),"Dados atualizados.")}>Atualizar</button></nav>
  {notice&&<p role="status" className="rounded-lg bg-teal-500/10 p-3 text-sm text-fg">{notice}</p>}
  {error&&<p role="alert" className="rounded-lg border border-red/30 bg-red/5 p-3 text-sm text-red">{error}</p>}
  {tab==="profile"&&<section className="rounded-xl border border-border bg-surface-50 p-5 sm:p-7"><h2 className="text-xl font-bold">Perfil público</h2><p className="mt-2 text-sm text-fg-muted">Os campos abaixo serão exibidos publicamente quando você publicar. Não informe endereço residencial ou outros dados privados.</p>
  <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-border p-4"><MarketplaceAvatar name={profile.displayName||"Servprox"} src={logo||""} size="h-20 w-20"/><div className="flex-1"><p className="font-semibold">Foto ou logotipo comercial</p><p className="mt-1 text-xs text-fg-muted">Imagem usada no perfil público publicado e nos documentos da empresa. PNG, JPEG ou WebP, até 2 MB. Envie somente imagem autorizada.</p><div className="mt-2 flex flex-wrap gap-2"><label className={secondary+(busy?" opacity-50":" cursor-pointer")}>Enviar imagem<input type="file" className="sr-only" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={event=>{const file=event.target.files?.[0];event.target.value="";if(!file)return;if(file.size>2*1024*1024||!["image/png","image/jpeg","image/webp"].includes(file.type)){setError("Selecione PNG, JPEG ou WebP de até 2 MB.");return;}void action(async()=>{const org=await api.uploadOrgLogo(file);setLogo(organizationLogoUrl(org.id,String(Date.now())));},"Imagem comercial atualizada.");}}/></label>{logo&&<button className={secondary} disabled={busy} onClick={()=>void action(async()=>{await api.deleteOrgLogo();setLogo(null);},"Imagem comercial removida.")}>Remover</button>}</div></div></div>
  <form className="mt-5 grid gap-4 sm:grid-cols-2" onSubmit={e=>{e.preventDefault();void action(()=>marketplaceRequest("/marketplace/me/profile","PUT",profile),"Perfil salvo.",true);}}>
   <label className="text-sm font-semibold">Nome comercial<input required minLength={3} maxLength={100} value={profile.displayName} onChange={e=>change("displayName",e.target.value)} className={field}/></label>
   <label className="text-sm font-semibold">Especialidade<select value={profile.category} onChange={e=>change("category",e.target.value)} className={field}>{categoryGroups.map(g=><optgroup key={g.name} label={g.name}>{g.items.map(i=><option key={i.name}>{i.name}</option>)}</optgroup>)}</select></label>
   <label className="text-sm font-semibold">Cidade<input required minLength={2} maxLength={100} value={profile.city} onChange={e=>change("city",e.target.value)} className={field}/></label>
   <label className="text-sm font-semibold">Estado<select value={profile.state} onChange={e=>change("state",e.target.value)} className={field}>{marketplaceStates.map(i=><option key={i}>{i}</option>)}</select></label>
   <label className="text-sm font-semibold sm:col-span-2">WhatsApp comercial (opcional, público)<input inputMode="tel" placeholder="86999990000" pattern="[1-9][0-9]{9,10}" value={profile.whatsapp} onChange={e=>change("whatsapp",e.target.value.replace(/[^0-9]/g,""))} maxLength={11} className={field}/></label>
   <label className="text-sm font-semibold sm:col-span-2">Descrição dos serviços<textarea required minLength={20} maxLength={1200} rows={5} value={profile.description} onChange={e=>change("description",e.target.value)} className={field}/></label>
   <label className="flex items-start gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={profile.published} onChange={e=>change("published",e.target.checked)}/> Quero tornar este perfil público e autorizo a exibição dos dados comerciais informados.</label>
   <div className="sm:col-span-2"><button disabled={busy} className={primary}>{busy?"Salvando...":"Salvar perfil"}</button></div>
  </form></section>}
  {tab==="verification"&&<MarketplaceVerificationPanel/>}
  {tab==="verification-admin"&&account.isVerificationAdmin&&<MarketplaceVerificationAdmin/>}
  {tab==="leads"&&<section className="space-y-3"><h2 className="text-xl font-bold">Solicitações de orçamento</h2><p className="text-sm text-fg-muted">Últimos 100 pedidos recebidos. Use os contatos apenas para responder à solicitação.</p>{!account.leads.length&&<p className="rounded-xl border border-border bg-surface-50 p-6">Nenhum orçamento recebido.</p>}
  {account.leads.map(l=><article key={l.id} className="space-y-4 rounded-xl border border-border bg-surface-50 p-5">
    <div className="flex flex-wrap justify-between gap-3"><div><h3 className="font-bold">{l.customerName}</h3><p className="text-sm text-fg-muted">{l.contact} · {new Date(l.createdAt).toLocaleString("pt-BR")}</p></div><span className="text-sm font-semibold">{statusLabels[l.status]??l.status}</span></div>
    <p className="whitespace-pre-wrap break-words text-sm">{l.message}</p>
    {l.proposalCents!=null&&<p className="text-sm font-semibold">Proposta: {money(l.proposalCents)} · {l.proposalTitle}</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={secondary} onClick={()=>setCustomerId(previous=>previous===l.id?null:l.id)}>{customerId===l.id?"Fechar perfil":"Ver perfil do cliente"}</button>
       <button type="button" className={secondary} onClick={()=>setChatId(previous=>previous===l.id?null:l.id)}>{chatId===l.id?"Fechar conversa":"Conversar com cliente"}</button>
      {l.status==="new"&&<><button disabled={busy} className={primary} onClick={()=>void action(()=>marketplaceRequest("/marketplace/me/leads/"+l.id,"PATCH",{status:"contacted"}),"Solicitação aceita. Prepare a proposta.")}>Aceitar solicitação</button><button disabled={busy} className={secondary} onClick={()=>void action(()=>marketplaceRequest("/marketplace/me/leads/"+l.id,"PATCH",{status:"closed"}),"Solicitação recusada.")}>Recusar</button></>}
      {(l.status==="contacted"||l.status==="quoted")&&<button disabled={busy} className={primary} onClick={()=>{setProposal({id:l.id,title:l.proposalTitle??l.message.slice(0,150),description:l.proposalDescription??l.message,price:l.proposalCents!=null?(l.proposalCents/100).toFixed(2).replace(".",","):"",date:l.proposalDate??""});setShare(null);}}>{l.status==="quoted"?"Revisar proposta / gerar novo link":"Preparar proposta"}</button>}
      {(l.status==="approved"||l.status==="quoted")&&<button className={secondary} disabled={busy} onClick={()=>void action(async()=>{const result=await marketplaceRequest<{token:string}>("/marketplace/me/leads/"+l.id+"/tracking-link","POST");setShare({id:l.id,url:window.location.origin+"/acompanhar#"+result.token});},"Novo link gerado. O link anterior foi invalidado.")}>Renovar link do cliente</button>}
      {l.status==="approved"&&l.jobId&&<Link className={primary} href={"/jobs/"+l.jobId}>Abrir ordem de serviço</Link>}
    </div>
    {customerId===l.id&&<MarketplaceCustomerHistory key={l.id} leadId={l.id}/>}
     {chatId===l.id&&<MarketplaceChat key={l.id} providerLeadId={l.id}/>}
    {proposal?.id===l.id&&<form className="space-y-3 rounded-xl border border-border p-4" onSubmit={e=>{e.preventDefault();const p=proposal;if(!p)return;const raw=p.price.trim().replace(",",".");if(!/^\d{1,7}(\.\d{1,2})?$/.test(raw)||Number(raw)<=0){setError("Informe um valor positivo com até duas casas decimais.");return;}void action(async()=>{const result=await marketplaceRequest<{token:string}>("/marketplace/me/leads/"+l.id+"/proposal","POST",{title:p.title,description:p.description,priceCents:Math.round(Number(raw)*100),...(p.date?{date:p.date}:{})});setShare({id:l.id,url:window.location.origin+"/acompanhar#"+result.token});setProposal(null);},"Proposta registrada. Compartilhe o link privado com o cliente.");}}>
      <label className="block text-sm font-semibold">Título<input className={field} required minLength={3} maxLength={150} value={proposal.title} onChange={e=>setProposal({...proposal,title:e.target.value})}/></label>
      <label className="block text-sm font-semibold">Descrição<textarea className={field} required minLength={3} maxLength={1500} value={proposal.description} onChange={e=>setProposal({...proposal,description:e.target.value})}/></label>
      <label className="block text-sm font-semibold">Valor (R$)<input className={field} required inputMode="decimal" value={proposal.price} onChange={e=>setProposal({...proposal,price:e.target.value})}/></label>
      <label className="block text-sm font-semibold">Data prevista (opcional)<input type="date" className={field} value={proposal.date} onChange={e=>setProposal({...proposal,date:e.target.value})}/></label>
      <p className="text-xs text-fg-muted">Um novo link invalida o anterior. A data é uma previsão, não um agendamento confirmado.</p>
      <button className={primary} disabled={busy}>Registrar proposta e gerar link</button> <button type="button" className={secondary} onClick={()=>setProposal(null)}>Cancelar</button>
    </form>}
    {share?.id===l.id&&<div className="space-y-2 rounded-lg border border-border p-3"><p className="text-sm">Compartilhe somente com o cliente. O link permite aprovar ou recusar a proposta e expira em 30 dias.</p><input readOnly className={field} value={share.url} onFocus={e=>e.target.select()}/><button className={secondary} onClick={()=>{void navigator.clipboard.writeText(share.url).then(()=>setNotice("Link copiado.")).catch(()=>setError("Selecione e copie o link manualmente."));}}>Copiar link</button></div>}
  </article>)} </section>}
  {tab==="ads"&&<section className="space-y-4"><h2 className="text-xl font-bold">ServProx Ads</h2><p className="text-sm text-fg-muted">Solicite um plano de destaque. Os valores são propostas comerciais; campanhas só podem ser ativadas pelo operador em modo de teste, sem cobrança.</p>
  <div className="grid gap-3 md:grid-cols-3">{marketplacePlans.map(plan=><article key={plan.id} className="rounded-xl border border-border bg-surface-50 p-5"><p className="text-sm font-bold">Destaque por {plan.days} {plan.days===1?"dia":"dias"}</p><p className="my-3 text-3xl font-black">{money(plan.priceCents)}</p><p className="mb-4 text-sm text-fg-muted">Posição patrocinada nas buscas compatíveis com sua categoria e cidade.</p><button disabled={busy||active||!isPublic} className={primary+" w-full"} onClick={()=>void action(()=>marketplaceRequest("/marketplace/me/campaigns","POST",{plan:plan.id}),"Solicitação de destaque registrada. Nenhum valor foi cobrado.")}>Solicitar destaque</button></article>)}</div>
  {!isPublic&&<p className="text-sm">Publique seu perfil para solicitar publicidade.</p>}{active&&<p className="text-sm">Já existe uma campanha pendente ou em andamento.</p>}
  <h3 className="font-bold">Histórico de campanhas</h3>{!account.campaigns.length&&<p className="text-sm text-fg-muted">Nenhuma campanha registrada.</p>}{account.campaigns.map(c=><div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-50 p-4"><div><p className="font-bold">{c.days} dias · {money(c.priceCents)}</p><p className="text-sm text-fg-muted">{c.status==="test_active"&&c.endsAt&&new Date(c.endsAt)<=new Date()?"Encerrado":statusLabels[c.status]??c.status}{c.endsAt?" · Até "+new Date(c.endsAt).toLocaleString("pt-BR"):""}</p></div>{c.status==="pending"&&<button disabled={busy} className={secondary} onClick={()=>void action(()=>marketplaceRequest("/marketplace/me/campaigns/"+c.id+"/cancel","PATCH"),"Solicitação cancelada.")}>Cancelar</button>}</div>)}</section>}
  {tab==="admin"&&admin&&<section className="space-y-4"><h2 className="text-xl font-bold">Operação de testes</h2><p className="text-sm text-fg-muted">Acesso restrito ao operador configurado. Ativações são gratuitas e não comprovam pagamento.</p><h3 className="font-bold">Perfis</h3>{admin.profiles.map(p=><div key={p.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-50 p-4"><div><p className="font-bold">{p.displayName}</p><p className="text-sm">{p.city} · {p.category} · {p.blocked?"Bloqueado":p.published?"Publicado":"Privado"}</p></div><button disabled={busy} className={secondary} onClick={()=>void action(()=>marketplaceRequest("/marketplace/test-admin/profiles/"+p.id,"PATCH",{blocked:!p.blocked}),"Moderação atualizada.")}>{p.blocked?"Desbloquear":"Bloquear"}</button></div>)}<h3 className="font-bold">Campanhas pendentes</h3>{!admin.campaigns.length&&<p className="text-sm">Nenhuma campanha pendente.</p>}{admin.campaigns.map(c=><div key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface-50 p-4"><div><p className="font-bold">{c.displayName} · {c.category}</p><p className="text-sm">{c.days} dias · {money(c.priceCents)} (valor ilustrativo)</p></div><div className="flex gap-2"><button disabled={busy} className={primary} onClick={()=>void action(()=>marketplaceRequest("/marketplace/test-admin/campaigns/"+c.id,"PATCH",{action:"activate_test"}),"Destaque de teste ativado, sem cobrança.")}>Ativar teste</button><button disabled={busy} className={secondary} onClick={()=>void action(()=>marketplaceRequest("/marketplace/test-admin/campaigns/"+c.id,"PATCH",{action:"reject"}),"Campanha recusada.")}>Recusar</button></div></div>)}</section>}
 </div>;
}
