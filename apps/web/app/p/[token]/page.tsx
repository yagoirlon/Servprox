import Link from "next/link";
import { api, type PortalSessionDTO } from "@/lib/api";
import { formatMoney } from "@ofp/shared";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { SponsorSlot } from "@/components/sponsor-slot";
import { PayButton } from "./pay-button";

const VIEW_LABELS: Record<string, string> = {
  balance: "Saldo",
  checkout: "Pagamento",
  receipts: "Recibos",
  service_plans: "Planos de serviço",
};

function UnavailableCard({ title, message }: { title: string; message: string }) {
  return (
    <main className="min-h-screen bg-surface-100 px-4 py-16 text-fg">
      <Card className="mx-auto max-w-xl text-center">
        <p className="text-xs font-bold uppercase tracking-[0.22em] text-accent">Portal ServProx</p>
        <h1 className="mt-3 text-3xl font-black tracking-tight">{title}</h1>
        <p className="mt-3 text-sm text-fg-muted">{message}</p>
      </Card>
    </main>
  );
}

export default async function PortalPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ paid?: string }>;
}) {
  const { token } = await params;
  const { paid } = await searchParams;

  let session: PortalSessionDTO | null = null;
  let failure: { title: string; message: string } | null = null;
  try {
    session = await api.portalSession(token);
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    const status = /^4\d\d:/.test(message) ? Number(message.slice(0, 3)) : 0;
    if (status === 410) {
      const body = message.includes("revoked")
        ? "Este link foi revogado pelo prestador. Solicite um novo link."
        : message.includes("disabled")
          ? "O prestador desativou o portal do cliente. Entre em contato para obter ajuda."
          : "Este link expirou. Solicite um novo ao prestador.";
      failure = { title: "Este link não está mais ativo", message: body };
    } else {
      failure = {
        title: "Este link do portal está indisponível",
        message: "Confira se copiou o link completo ou solicite um novo link seguro ao prestador. Nenhuma informação pessoal ou financeira foi exibida.",
      };
    }
  }

  if (failure) return <UnavailableCard title={failure.title} message={failure.message} />;
  if (!session) {
    return (
      <UnavailableCard
        title="Não foi possível carregar o portal"
        message="Ocorreu um erro ao carregar o portal. Tente novamente em instantes."
      />
    );
  }

  const { org, customer, views, balance, checkout, receipts, servicePlans } = session;
  const showBalance = views.includes("balance");
  const showCheckout = views.includes("checkout");
  const showReceipts = views.includes("receipts");
  const showPlans = views.includes("service_plans");

  return (
    <main className="min-h-screen bg-surface-100 text-fg">
      <header className="border-b border-border bg-surface-50">
        <div className="mx-auto flex h-16 w-[min(1080px,calc(100%-32px))] items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="ofp-brand-mark h-9 w-9 text-xs">{org.name.slice(0, 2).toUpperCase()}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">{org.name}</p>
              <p className="text-xs text-fg-muted">Portal do cliente</p>
            </div>
          </div>
          <span className="text-xs text-fg-muted">Acesso de {customer.name}</span>
        </div>
      </header>

      <div className="mx-auto w-[min(1080px,calc(100%-32px))] py-8">
        <div className="mb-6">
          <h1 className="text-3xl font-black tracking-tight">Olá, {customer.name.split(" ")[0]}</h1>
          <p className="mt-1 max-w-2xl text-sm text-fg-muted">
            Consulte seu saldo, recibos e planos de serviço neste link seguro.
          </p>
        </div>

        {paid === "1" ? (
          <div role="status" className="mb-6 rounded-xl border border-green/40 bg-green/10 p-4 text-sm text-green">
            Solicitação de pagamento concluída. Confira abaixo se o pagamento já foi confirmado.
          </div>
        ) : null}

        {org.sponsorEnabled ? <SponsorSlot /> : null}

        <nav aria-label="Seções do portal" className="mb-6 flex flex-wrap gap-2">
          {views.map((view) => (
            <a
              key={view}
              href={`#${view}`}
              className="rounded-lg border border-border bg-surface-50 px-3 py-1.5 text-sm font-medium text-fg-link no-underline hover:bg-surface-200"
            >
              {VIEW_LABELS[view] ?? view}
            </a>
          ))}
        </nav>

        <div className="grid grid-cols-1 gap-6">
          {showBalance ? (
            <Card id="balance">
              <CardHeader>
                <CardTitle>Saldo das faturas</CardTitle>
              </CardHeader>
              <CardContent>
                {balance.invoices.length === 0 ? (
                  <p className="py-6 text-center text-sm text-fg-muted">Você não possui saldo em aberto. 🎉</p>
                ) : (
                  <div className="grid gap-3">
                    {balance.invoices.map((invoice) => (
                      <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-200 p-4">
                        <div>
                          <p className="text-sm font-semibold">Fatura {invoice.number}</p>
                          <p className="text-xs text-fg-muted">
                            {formatMoney(invoice.total)} total · {formatMoney(invoice.paid)} pago
                            {invoice.dueAt ? ` · vence em ${new Date(invoice.dueAt).toLocaleDateString("pt-BR")}` : ""}
                          </p>
                        </div>
                        <p className="text-base font-black">{formatMoney(invoice.remaining)} em aberto</p>
                      </div>
                    ))}
                    <p className="text-right text-sm font-semibold">
                      Total em aberto: <span className="text-base font-black">{formatMoney(balance.totalRemaining)}</span>
                    </p>
                  </div>
                )}
                <p className="mt-4 text-xs text-fg-dim">{balance.paymentInstructions}</p>
              </CardContent>
            </Card>
          ) : null}

          {showCheckout ? (
            <Card id="checkout">
              <CardHeader>
                <CardTitle>Pagamento</CardTitle>
              </CardHeader>
              <CardContent>
                {balance.invoices.length === 0 ? (
                  <p className="py-6 text-center text-sm text-fg-muted">Nenhum pagamento pendente no momento.</p>
                ) : checkout.available ? (
                  <div className="grid gap-3">
                    {balance.invoices.map((invoice) => (
                      <div key={invoice.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-200 p-4">
                        <div>
                          <p className="text-sm font-semibold">Fatura {invoice.number}</p>
                          <p className="text-xs text-fg-muted">Pague o saldo de {formatMoney(invoice.remaining)} online com segurança.</p>
                        </div>
                        <PayButton token={token} invoiceId={invoice.id} number={invoice.number} remaining={invoice.remaining} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="rounded-lg bg-surface-200 p-4">
                    <p className="text-sm font-medium">O pagamento online não está habilitado para este prestador.</p>
                    <p className="mt-1 text-xs text-fg-muted">{balance.paymentInstructions}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}

          {showReceipts ? (
            <Card id="receipts">
              <CardHeader>
                <CardTitle>Recibos</CardTitle>
              </CardHeader>
              <CardContent>
                {receipts.length === 0 ? (
                  <p className="py-6 text-center text-sm text-fg-muted">Nenhuma fatura paga ainda.</p>
                ) : (
                  <div className="grid gap-3">
                    {receipts.map((receipt) => (
                      <div key={receipt.id} className="rounded-lg bg-surface-200 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold">Fatura {receipt.number}</p>
                          <p className="text-sm font-black text-green">{formatMoney(receipt.total)} pago</p>
                        </div>
                        <ul className="mt-2 grid gap-1">
                          {receipt.payments.map((payment, index) => (
                            <li key={index} className="flex justify-between text-xs text-fg-muted">
                              <span className="capitalize">{{card:"Cartão", cash:"Dinheiro", check:"Cheque", bank_transfer:"Transferência", pix:"PIX", manual:"Manual"}[payment.method] ?? payment.method} · pagamento em {new Date(payment.paidAt).toLocaleDateString("pt-BR")}</span>
                              <span>{formatMoney(payment.amount)}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}

          {showPlans ? (
            <Card id="service_plans">
              <CardHeader>
                <CardTitle>Planos de serviço</CardTitle>
              </CardHeader>
              <CardContent>
                {servicePlans.length === 0 ? (
                  <p className="py-6 text-center text-sm text-fg-muted">Você não possui plano de serviço ativo.</p>
                ) : (
                  <div className="grid gap-3">
                    {servicePlans.map((plan) => (
                      <div key={plan.id} className="rounded-lg bg-surface-200 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-semibold">{plan.planName}</p>
                          <span className="rounded-full bg-accent-muted px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-accent">
                            {{active:"Ativo", expired:"Expirado", canceled:"Cancelado", paused:"Pausado"}[plan.status] ?? plan.status}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-fg-muted">
                          {plan.visitsCompleted} de {plan.visitsIncluded} visitas utilizadas
                          {plan.renewsAt ? ` · renovação em ${new Date(plan.renewsAt).toLocaleDateString("pt-BR")}` : ""}
                        </p>
                        {plan.nextVisit ? (
                          <p className="mt-1 text-xs text-fg-dim">
                            Próxima visita: {plan.nextVisit.title}
                            {plan.nextVisit.dueAt ? ` · ${new Date(plan.nextVisit.dueAt).toLocaleDateString("pt-BR")}` : ""}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <footer className="mt-10 border-t border-border pt-4 text-center text-xs text-fg-dim">
          Dúvidas? Fale com {org.name}
          {org.publicPhone ? ` · ${org.publicPhone}` : ""}
          {org.publicEmail ? ` · ${org.publicEmail}` : ""}.
        </footer>
      </div>
    </main>
  );
}
