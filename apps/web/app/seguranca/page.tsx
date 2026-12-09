"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { ServProxLogo } from "@/components/servprox-logo";
import { marketplaceRequest } from "@/lib/marketplace-api";

type Kind = "provider" | "consumer";
type Mode = "request" | "account" | "reset" | "verify";
type Status = { email: string; emailVerified: boolean; mailAvailable: boolean; phoneNumber: string | null; phoneVerified: boolean; pendingPhone: string | null; smsAvailable: boolean };
const field = "mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-3 text-slate-900";
const primary = "w-full rounded-xl bg-teal-700 px-4 py-3 font-bold text-white hover:bg-teal-800 disabled:opacity-50";

export default function SecurityPage() {
  const parsedLocation = useRef(false);
  const [initialized, setInitialized] = useState(false);
  const [kind, setKind] = useState<Kind>("provider");
  const [mode, setMode] = useState<Mode>("request");
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [status, setStatus] = useState<Status | null>(null);
  const [phone, setPhone] = useState("");
  const [smsCode, setSmsCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const route = kind === "provider" ? "/auth/account" : "/marketplace/consumer/security";
  const back = kind === "provider" ? "/login" : "/cliente";

  useEffect(() => {
    if (parsedLocation.current) return;
    parsedLocation.current = true;
    const query = new URLSearchParams(window.location.search);
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    setKind(query.get("tipo") === "cliente" ? "consumer" : "provider");
    setMode(query.get("modo") === "conta" ? "account" : "request");
    const action = fragment.get("purpose");
    const scopedKind = fragment.get("kind");
    const privateToken = fragment.get("token");
    if (privateToken && /^[a-f0-9]{64}$/.test(privateToken) && (action === "reset" || action === "verify") && (scopedKind === "provider" || scopedKind === "consumer")) {
      setKind(scopedKind);
      setMode(action);
      setToken(privateToken);
    } else if (window.location.hash) {
      setError("Link inválido. Solicite um novo pela sua conta.");
    }
    // A private token is retained only in component memory, never in persistent storage.
    if (window.location.hash) window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    setInitialized(true);
  }, []);

  useEffect(() => {
    if (!initialized || mode !== "account") return;
    let active = true;
    setLoading(true);
    marketplaceRequest<Status>(route + "/status").then(value => { if (active) setStatus(value); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : "Não foi possível carregar a conta."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [initialized, mode, route]);

  async function action(endpoint: string, body: object, finish = false) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await marketplaceRequest<{ message: string }>(route + endpoint, "POST", body);
      setNotice(result.message);
      if (endpoint === "/request-phone-verification" || endpoint === "/verify-phone") {
        setSmsCode("");
        const updated = await marketplaceRequest<Status>(route + "/status");
        setStatus(updated);
        if (endpoint === "/verify-phone") setPhone("");
      }
      if (finish) { setCompleted(true); setToken(""); setPassword(""); setRepeat(""); setCurrentPassword(""); }
    } catch (e) { setError(e instanceof Error ? e.message : "Não foi possível concluir. Tente novamente."); }
    finally { setBusy(false); }
  }

  function submitPassword(event: FormEvent, change: boolean) {
    event.preventDefault();
    if (password !== repeat) { setError("As senhas precisam ser iguais."); return; }
    void action(change ? "/change-password" : "/reset", change ? { currentPassword, newPassword: password } : { token, password }, true);
  }

  const title = mode === "account" ? "Segurança da conta" : mode === "verify" ? "Confirmar e-mail" : mode === "reset" ? "Redefinir senha" : "Recuperar acesso";
  return (
    <main className="min-h-screen bg-slate-50 px-5 py-12 text-slate-900">
      <div className="mx-auto max-w-lg">
        <Link href="/servicos" className="mb-8 inline-flex no-underline"><ServProxLogo variant="light" size="large"/></Link>
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
          <p className="mb-2 text-xs font-bold uppercase tracking-widest text-teal-700">Proteção da sua conta</p>
          <h1 className="text-3xl font-black tracking-tight">{title}</h1>
          <p className="mt-2 text-sm text-slate-600">Área {kind === "provider" ? "do profissional" : "do cliente"} · ServProx</p>
          {notice && <p role="status" className="mt-5 rounded-xl bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
          {error && <p role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          {!initialized || loading ? <p className="mt-5 text-sm" role="status">Carregando…</p> : completed ? <Link href={back} className="mt-5 block rounded-xl bg-teal-700 p-3 text-center font-bold text-white">Voltar à área de acesso</Link> : <>
            {mode === "request" && <form className="mt-6 space-y-4" onSubmit={event => { event.preventDefault(); void action("/request-reset", { email }); }}>
              <label className="block text-sm font-semibold">Tipo de conta<select className={field} value={kind} onChange={event => { setKind(event.target.value as Kind); setError(""); setNotice(""); }}><option value="provider">Profissional</option><option value="consumer">Cliente</option></select></label>
              <label className="block text-sm font-semibold">E-mail cadastrado<input type="email" required maxLength={320} autoComplete="email" className={field} value={email} onChange={event => setEmail(event.target.value)}/></label>
              <p className="text-xs leading-5 text-slate-500">Por segurança, a recuperação está disponível somente para contas cujo e-mail já foi confirmado. Se a conta ainda não foi confirmada, entre com a senha atual ou procure o suporte.</p>
              <button disabled={busy} className={primary}>{busy ? "Aguarde…" : "Enviar link de recuperação"}</button>
            </form>}
            {mode === "verify" && <div className="mt-6 space-y-4"><p className="text-sm text-slate-600">Confirme a propriedade deste endereço de e-mail. O link é válido por 24 horas e só pode ser usado uma vez.</p><button type="button" disabled={busy || !token} className={primary} onClick={() => void action("/verify", { token }, true)}>{busy ? "Confirmando…" : "Confirmar meu e-mail"}</button></div>}
            {(mode === "reset" || (mode === "account" && status && kind === "provider")) && <form className="mt-6 space-y-4" onSubmit={event => submitPassword(event, mode === "account")}>
              {mode === "account" && <h2 className="font-bold">Alterar senha</h2>}
              {mode === "account" && <label className="block text-sm font-semibold">Senha atual<input required type="password" maxLength={128} autoComplete="current-password" className={field} value={currentPassword} onChange={event => setCurrentPassword(event.target.value)}/></label>}
              <label className="block text-sm font-semibold">Nova senha<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" className={field} value={password} onChange={event => setPassword(event.target.value)}/></label>
              <label className="block text-sm font-semibold">Repita a nova senha<input required type="password" minLength={12} maxLength={128} autoComplete="new-password" className={field} value={repeat} onChange={event => setRepeat(event.target.value)}/></label>
              <p className="text-xs text-slate-600">Use no mínimo 12 caracteres. A troca encerra as sessões anteriores.</p>
              <button disabled={busy || (mode === "reset" && !token)} className={primary}>{busy ? "Aguarde…" : "Salvar nova senha"}</button>
            </form>}
            {mode === "account" && status && <div className="mt-6 rounded-xl border border-slate-200 p-4"><p className="text-sm font-semibold">E-mail de acesso</p><p className="break-all text-sm text-slate-600">{status.email}</p><p className={"mt-2 text-sm font-semibold " + (status.emailVerified ? "text-teal-700" : "text-amber-700")}>{status.emailVerified ? "E-mail confirmado" : "E-mail ainda não confirmado"}</p>
              {!status.emailVerified && <><p className="mt-2 text-xs text-slate-600">{status.mailAvailable ? "Confirme seu e-mail para habilitar a recuperação de senha." : "O serviço de e-mail ainda não está configurado pelo administrador."}</p><button type="button" disabled={busy || !status.mailAvailable} className={primary + " mt-3"} onClick={() => void action("/request-verification", {})}>Enviar confirmação de e-mail</button></>}
              {kind === "consumer" && <Link href="/cliente" className="mt-3 inline-block text-sm font-semibold underline">Alterar senha na área do cliente</Link>}
            </div>}
            {mode === "account" && status && <div className="mt-4 rounded-xl border border-slate-200 p-4 space-y-3">
              <h2 className="font-bold">Confirmação de celular</h2>
              <p className={"text-sm font-semibold " + (status.phoneVerified ? "text-teal-700" : "text-amber-700")}>{status.phoneVerified ? "Celular confirmado: " + status.phoneNumber : "Celular ainda não confirmado"}</p>
              <p className="text-xs leading-5 text-slate-600">Confirme que você tem acesso ao número informado. Isso não substitui a verificação de identidade e não altera seu acesso por senha.</p>
              {!status.smsAvailable ? <p className="text-xs text-slate-600">O envio de SMS ainda não foi configurado pelo administrador.</p> : !status.emailVerified ? <p className="text-xs text-slate-600">Confirme primeiro seu e-mail e depois volte a esta página.</p> : <>
                <form className="space-y-3" onSubmit={event => { event.preventDefault(); void action("/request-phone-verification", { phone: phone || status.pendingPhone || "" }); }}>
                  <label className="block text-sm font-semibold">{status.phoneVerified ? "Novo celular (opcional)" : "Celular com DDD"}<input type="tel" autoComplete="tel" required={!status.pendingPhone} maxLength={30} placeholder="(86) 99999-0000" className={field} value={phone} onChange={event => setPhone(event.target.value)}/></label>
                  <button type="submit" disabled={busy || !(phone.trim() || status.pendingPhone)} className={primary}>{status.pendingPhone ? "Solicitar novo SMS" : "Enviar código por SMS"}</button>
                </form>
                {status.pendingPhone && <form className="space-y-3" onSubmit={event => { event.preventDefault(); void action("/verify-phone", {code:smsCode}); }}>
                  <p className="text-sm text-slate-600">Código solicitado para {status.pendingPhone}. Válido por até 10 minutos.</p>
                  <label className="block text-sm font-semibold">Código de seis dígitos<input required type="text" autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} className={field} value={smsCode} onChange={event => setSmsCode(event.target.value.replace(/[^0-9]/g,""))}/></label>
                  <button disabled={busy || smsCode.length !== 6} className={primary}>Confirmar celular</button>
                </form>}
                <p className="text-xs text-slate-500">Aguarde pelo menos um minuto entre envios. Após cinco tentativas incorretas, solicite outro código.</p>
              </>}
            </div>}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm"><Link href={mode === "account" && kind === "provider" ? "/" : back} className="font-semibold text-teal-800">← Voltar</Link>{(mode === "verify" || mode === "reset") && <button type="button" className="font-semibold text-teal-800" onClick={() => { setMode("request"); setToken(""); setError(""); setNotice(""); setPassword(""); setRepeat(""); }}>Solicitar novo link</button>}</div>
          </>}
        </section>
      </div>
    </main>
  );
}

