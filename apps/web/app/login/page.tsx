"use client";

import { useState } from "react";
import Link from "next/link";
import { ServProxLogo } from "@/components/servprox-logo";
import { useRouter } from "next/navigation";
import { login, currentUser, ApiError } from "@/lib/api";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      let session;
      try { session = await currentUser(); } catch { throw new Error("Login recebido, mas a sessão não foi confirmada. Use o mesmo endereço de servidor para o site e a API (não misture localhost com 127.0.0.1) e tente novamente."); }
      router.replace(session.role === "owner" ? "/marketplace" : "/");
      router.refresh();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.status === 401 ? "E-mail ou senha incorretos." : err.status === 429 ? "Muitas tentativas. Tente novamente em alguns minutos." : err.status >= 500 ? "O servidor encontrou um erro. Confira a API e o banco de dados." : "Não foi possível autenticar. Confira os dados informados.");
      } else setError(err instanceof Error ? err.message : "Não foi possível conectar à API.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface-100 p-4">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <Link href="/servicos" className="mb-2 inline-flex self-start no-underline"><ServProxLogo size="large" /></Link>
          <CardTitle>Entrar na ServProx</CardTitle>
          <CardDescription>Acesse seu painel de gestão de serviços.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="mb-1.5 block text-xs text-fg-muted">E-mail</label>
              <Input
                id="login-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="voce@exemplo.com"
                required
              />
            </div>
            <div>
              <label htmlFor="login-password" className="mb-1.5 block text-xs text-fg-muted">Senha</label>
              <Input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Senha"
                required
              />
            </div>
            <Button type="submit" className="w-full" disabled={submitting}>
              {submitting ? "Entrando…" : "Entrar"}
            </Button>
            {error && (
              <p role="alert" className="rounded-lg border border-red/25 bg-red/5 px-3 py-2 text-sm text-red">
                {error}
              </p>
            )}
          </form>
          <p className="mt-4 text-sm"><Link href="/seguranca?tipo=prestador" className="font-semibold">Esqueci minha senha</Link></p>
          <div className="mt-5 flex justify-between text-sm"><Link href="/servicos">Buscar serviços</Link><Link href="/cadastro">Criar conta de prestador</Link></div>
          <p className="mt-3 text-center text-sm">É cliente? <Link href="/cliente" className="font-semibold">Acesse sua conta</Link>.</p>
          <p className="mt-4 text-center text-xs leading-5 text-fg-muted">
            O cadastro de novas empresas é controlado pelo administrador e está desativado por padrão em produção.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

