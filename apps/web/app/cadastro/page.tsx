"use client";
import Link from "next/link";
import { ServProxLogo } from "@/components/servprox-logo";
import {useRouter} from "next/navigation";
import {useState} from "react";
import {marketplaceRequest,MarketplaceError} from "@/lib/marketplace-api";
export default function Cadastro(){
 const router=useRouter();const [busy,setBusy]=useState(false);const [error,setError]=useState("");
 async function submit(event:React.FormEvent<HTMLFormElement>){
   event.preventDefault();if(busy)return;const data=new FormData(event.currentTarget);setBusy(true);setError("");
   try{await marketplaceRequest("/auth/register","POST",{name:data.get("name"),orgName:data.get("orgName"),email:data.get("email"),password:data.get("password")});await marketplaceRequest("/auth/me");router.replace("/marketplace");router.refresh();}
   catch(e){setError(e instanceof MarketplaceError?(e.status===403?"Cadastro de prestadores desativado neste ambiente. Solicite ao administrador.":e.status===409?"Já existe uma conta com esse e-mail. Entre com sua senha.":e.status===400?"Confira nome, empresa, e-mail e senha (mínimo de 12 caracteres).":e.status===429?"Muitas tentativas. Aguarde alguns minutos.":e.status===401?"Conta criada, mas a sessão não foi confirmada. Tente entrar pelo login.":e.status>=500?"Não foi possível concluir o cadastro. Confira a API e o banco de dados.":e.message):"Não foi possível cadastrar.");}finally{setBusy(false);}
 }
 return <main className="grid min-h-screen place-items-center bg-slate-100 px-4 py-10 text-slate-900"><div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-7 shadow-sm"><Link href="/servicos" className="inline-flex items-center gap-2 no-underline hover:no-underline" aria-label="Voltar aos serviços da ServProx"><span aria-hidden="true" className="text-teal-800">←</span><ServProxLogo variant="light" /></Link><h1 className="mt-5 text-3xl font-black">Cadastre seu serviço</h1><p className="mt-2 text-sm text-slate-600">Crie sua conta de teste e gerencie seu perfil e orçamentos. Não use dados pessoais reais neste ambiente local.</p><form onSubmit={submit} className="mt-6 space-y-4">
 { [["name","Seu nome","text"],["orgName","Nome do negócio","text"],["email","E-mail","email"],["password","Senha (mínimo 12 caracteres)","password"]].map(([name,label,type])=><label key={name} className="block text-sm font-semibold">{label}<input name={name} type={type} required minLength={name==="password"?12:1} maxLength={name==="password"?128:name==="email"?320:200} autoComplete={name==="password"?"new-password":name==="email"?"email":"off"} className="mt-1 block w-full rounded-lg border border-slate-300 p-3"/></label>)}
 {error&&<p role="alert" className="text-red-700">{error}</p>}<button disabled={busy} className="w-full rounded-lg bg-teal-700 p-3 font-bold text-white disabled:opacity-50">{busy?"Criando conta...":"Criar conta gratuita"}</button></form><p className="mt-4 text-sm">Já tem conta? <Link href="/login" className="font-bold text-teal-800">Entrar</Link></p><p className="mt-5 text-xs text-slate-500">Beta local · Base OpenFieldPro · <a href="https://github.com/yagoirlon/Servprox">Código-fonte AGPL</a></p></div></main>
}
