"use client";

import { useEffect, useState } from "react";
import { api, type PortalLinkDTO, type PortalLinkScope } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const SCOPE_LABELS: Record<PortalLinkScope, string> = {
  balance: "Saldo da fatura",
  checkout: "Checkout / pagar",
  receipts: "Recibos",
  service_plans: "Planos de serviço",
};

const TTL_OPTIONS = [
  { value: "7", label: "7 dias" },
  { value: "30", label: "30 dias" },
  { value: "90", label: "90 dias" },
  { value: "365", label: "1 ano" },
  { value: "null", label: "Sem expiração" },
];

function linkState(link: PortalLinkDTO): { label: string; className: string } {
  if (link.revokedAt) return { label: "Revogado", className: "bg-red/10 text-red" };
  if (link.expiresAt && new Date(link.expiresAt).getTime() < Date.now()) return { label: "Expirado", className: "bg-red/10 text-red" };
  return { label: "Ativo", className: "bg-green/10 text-green" };
}

export function CustomerPortalLinks({ customerId }: { customerId: string }) {
  const [links, setLinks] = useState<PortalLinkDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedScopes, setSelectedScopes] = useState<PortalLinkScope[]>(["balance", "checkout", "receipts", "service_plans"]);
  const [ttl, setTtl] = useState("30");
  const [creating, setCreating] = useState(false);

  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [sendNotice, setSendNotice] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      setLinks(await api.portalLinks(customerId));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar os links do portal");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customerId]);

  function toggleScope(scope: PortalLinkScope) {
    setSelectedScopes((current) =>
      current.includes(scope) ? current.filter((item) => item !== scope) : [...current, scope],
    );
  }

  async function createLink() {
    if (selectedScopes.length === 0) return;
    setCreating(true);
    setError(null);
    try {
      const result = await api.createPortalLink({
        customerId,
        scopes: selectedScopes,
        expiresInDays: ttl === "null" ? null : Number(ttl),
      });
      setNewToken(result.token);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível criar o link do portal");
    } finally {
      setCreating(false);
    }
  }

  async function copyToken() {
    if (!newToken) return;
    const url = `${window.location.origin}/p/${newToken}`;
    await navigator.clipboard.writeText(url).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function revoke(id: string) {
    setRevokingId(id);
    try {
      await api.revokePortalLink(id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível revogar o link do portal");
    } finally {
      setRevokingId(null);
    }
  }

  async function send(id: string) {
    setSendingId(id);
    setSendNotice(null);
    setError(null);
    try {
      const result = await api.sendPortalLink(id);
      setSendNotice(`Link do portal enviado por e-mail para ${result.to}.`);
      await load();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Não foi possível enviar o link do portal por e-mail";
      setError(message.replace(/^\d+:\s*/, ""));
    } finally {
      setSendingId(null);
    }
  }

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between">
        <CardTitle>Links do portal do cliente</CardTitle>
        <Button size="sm" onClick={() => { setNewToken(null); setDialogOpen(true); }}>
          Novo link
        </Button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="py-6 text-center text-sm text-fg-muted">Carregando links do portal…</p>
        ) : error ? (
          <div className="rounded-lg border border-red/30 bg-red/5 p-3">
            <p className="text-sm font-medium text-red">Links do portal indisponíveis</p>
            <p className="mt-1 text-xs text-fg-muted">{error}</p>
          </div>
        ) : (
          <div className="grid gap-3">
            {sendNotice ? (
              <div role="status" className="rounded-lg border border-green/40 bg-green/10 p-3">
                <p className="text-sm text-green">{sendNotice}</p>
              </div>
            ) : null}
            {links.length === 0 ? (
              <div className="rounded-xl border border-border bg-surface-200 p-4">
                <p className="text-sm font-medium text-fg">Ainda não há link do portal.</p>
                <p className="mt-1 text-xs text-fg-muted">
                  Crie um link assinado com expiração para compartilhar o saldo, o checkout, os recibos e os planos de serviço do cliente.
                  Você pode revogá-lo a qualquer momento.
                </p>
              </div>
            ) : (
              links.map((link) => {
                const state = linkState(link);
                const active = state.label === "Ativo";
                return (
                  <div key={link.id} className="rounded-xl border border-border bg-surface-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <code className="rounded bg-surface-300 px-2 py-0.5 text-xs font-semibold text-fg">{link.tokenPrefix}…</code>
                        <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${state.className}`}>
                          {state.label}
                        </span>
                      </div>
                    <div className="flex items-center gap-2">
                      {active ? (
                        <>
                          <Button size="sm" variant="secondary" disabled={sendingId === link.id} onClick={() => void send(link.id)}>
                            {sendingId === link.id ? "Enviando…" : "Enviar e-mail"}
                          </Button>
                          {revokingId === link.id ? (
                            <>
                              <Button size="sm" variant="ghost" onClick={() => setRevokingId(null)}>Manter</Button>
                              <Button size="sm" variant="danger" onClick={() => void revoke(link.id)}>Confirmar revogação</Button>
                            </>
                          ) : (
                            <Button size="sm" variant="ghost" onClick={() => setRevokingId(link.id)}>Revogar</Button>
                          )}
                        </>
                      ) : null}
                    </div>
                    </div>
                    <p className="mt-2 text-xs text-fg-muted">
                      {link.scopes.map((scope) => SCOPE_LABELS[scope]).join(" · ")}
                    </p>
                    <p className="mt-1 text-xs text-fg-dim">
                      {link.expiresAt ? `Expira ${new Date(link.expiresAt).toLocaleDateString()} · ` : "Sem expiração · "}
                      {link.lastUsedAt ? `usado pela última vez em ${new Date(link.lastUsedAt).toLocaleDateString()} · ` : "nunca usado · "}
                      {link.sentCount > 0 ? `enviado por e-mail ${link.sentCount}×${link.lastSentAt ? ` (${new Date(link.lastSentAt).toLocaleDateString()})` : ""}` : "ainda não enviado por e-mail"}
                    </p>
                  </div>
                );
              })
            )}
          </div>
        )}
      </CardContent>

      <Dialog open={dialogOpen} onOpenChange={(open) => { if (!creating) setDialogOpen(open); }}>
        <DialogHeader>
          <DialogTitle>Novo link do portal do cliente</DialogTitle>
          <DialogDescription>
            Escolha quais telas este link abre. O link expira automaticamente e pode ser revogado a qualquer momento.
          </DialogDescription>
        </DialogHeader>
        <DialogContent>
          <fieldset className="grid gap-2">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-fg-dim">Telas</legend>
            {Object.entries(SCOPE_LABELS).map(([scope, label]) => (
              <label key={scope} className="flex items-center gap-3 rounded-lg border border-border bg-surface-300 px-3 py-2 text-sm text-fg">
                <input
                  type="checkbox"
                  checked={selectedScopes.includes(scope as PortalLinkScope)}
                  onChange={() => toggleScope(scope as PortalLinkScope)}
                  className="h-4 w-4 accent-accent"
                />
                {label}
              </label>
            ))}
            {selectedScopes.length === 0 ? (
              <p className="text-xs text-red">Selecione pelo menos uma tela.</p>
            ) : null}
          </fieldset>

          <label className="mt-4 block text-sm text-fg">
            <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-fg-dim">Expiração</span>
            <select value={ttl} onChange={(event) => setTtl(event.target.value)} className="h-10 w-full rounded-lg border border-border bg-surface-300 px-3 text-sm text-fg">
              {TTL_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>

          {newToken ? (
            <div className="mt-4 rounded-xl border border-green/40 bg-green/10 p-4">
              <p className="text-sm font-semibold text-green">Link do portal criado</p>
              <p className="mt-1 text-xs text-fg-muted">
                Compartilhe este link com o cliente. Ele é exibido apenas uma vez — copie agora.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-surface-300 px-3 py-2 text-xs text-fg" data-testid="new-portal-link">
                  {window.location.origin}/p/{newToken}
                </code>
                <Button size="sm" variant="secondary" onClick={() => void copyToken()}>
                  {copied ? "Copiado" : "Copiar"}
                </Button>
              </div>
            </div>
          ) : null}
        </DialogContent>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setDialogOpen(false)}>Fechar</Button>
          {newToken ? null : (
            <Button onClick={() => void createLink()} disabled={selectedScopes.length === 0 || creating}>
              {creating ? "Criando…" : "Criar link"}
            </Button>
          )}
        </DialogFooter>
      </Dialog>
    </Card>
  );
}
