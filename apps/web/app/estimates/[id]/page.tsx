"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { billingCurrency, formatMoney, parseMoneyInput } from "@ofp/shared";
import { api, type BusinessSettingsDTO, type EstimateOption } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { MessageSendDialog } from "@/components/message-send-dialog";

type EstimateDetail = Awaited<ReturnType<typeof api.estimate>>;
const labels:Record<string,string>={draft:"Rascunho",sent:"Enviado",approved:"Aprovado",declined:"Recusado",expired:"Expirado",pending:"Pendente"};

export default function EstimateDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [estimate, setEstimate] = useState<EstimateDetail | null>(null);
  const [activeId, setActiveId] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [description, setDescription] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [price, setPrice] = useState("");
  const [discounts, setDiscounts] = useState<BusinessSettingsDTO["taxes"]["discounts"]>([]);
  const [discountsEnabled, setDiscountsEnabled] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const value = await api.estimate(id);
      setEstimate(value);
      setActiveId((current) => current || value.options[0]?.id || "");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar o orçamento");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
    void api.org().then((org) => {
      setDiscounts(org?.businessSettings?.taxes?.discounts ?? []);
      setDiscountsEnabled(org?.businessSettings?.taxes?.discountsEnabled ?? true);
    }).catch(() => {});
  }, [load]);

  const active = estimate?.options.find((option) => option.id === activeId) ?? estimate?.options[0];
  const editable = estimate?.status === "draft" || estimate?.status === "sent";

  async function downloadPdf() {
    setDownloadingPdf(true);
    setError(null);
    try {
      const { blob, filename } = await api.estimatePdf(id);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível baixar o PDF");
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function refreshAfter(action: () => Promise<unknown>): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await action();
      await load();
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível atualizar o orçamento");
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <div className="grid gap-4"><Skeleton className="h-12 w-72" /><Skeleton className="h-96 rounded-xl" /></div>;
  if (!estimate) return <Card><div className="grid justify-items-center gap-3 py-10"><p className="text-sm text-red">{error ?? "Orçamento não encontrado"}</p><Button onClick={() => void load()}>Tentar novamente</Button></div></Card>;

  return (
    <div>
      <PageHeader
        title={estimate.number}
        description={`${labels[estimate.status??"pending"] ?? "Em análise"} · ${estimate.options.length} opção(ões)`}
        actions={<div className="flex flex-wrap gap-2">
          <Link href={`/estimates/${id}/preview`}><Button size="sm" variant="secondary">Visualizar</Button></Link>
          <Button size="sm" variant="secondary" disabled={downloadingPdf} onClick={() => void downloadPdf()}>{downloadingPdf ? "Preparando…" : "Baixar PDF"}</Button>
          <Button size="sm" variant="secondary" onClick={() => setEmailOpen(true)}>Enviar por e-mail</Button>
          {estimate.status === "draft" ? <Button size="sm" disabled={busy} onClick={() => refreshAfter(() => api.markEstimateSent(id))}>Marcar como enviado</Button> : null}
          {estimate.status === "approved" ? <Button size="sm" disabled={busy || Boolean(estimate.copiedToJobAt)} onClick={() => refreshAfter(() => api.copyApprovedEstimateToJob(id))}>{estimate.copiedToJobAt ? "Copiado para o serviço" : "Copiar serviço aprovado para a ordem"}</Button> : null}
        </div>}
      />
      {error ? <Card className="mb-4 border-red/30 bg-red/5"><p className="text-sm text-red">{error}</p></Card> : null}
      {estimate.deposit && estimate.deposit.requiredCents > 0 ? (
        <Card className={`mb-4 ${estimate.deposit.collected ? "border-green/40 bg-green/10" : "border-yellow/40 bg-yellow/10"}`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-sm font-semibold text-fg">Entrada necessária</p>
              <p className="mt-1 text-xs text-fg-muted">
                {formatMoney(estimate.deposit.requiredCents)} de entrada · {formatMoney(estimate.deposit.collectedCents)} recebido · {formatMoney(estimate.deposit.remainingCents)} restante
              </p>
            </div>
            {estimate.deposit.invoice ? (
              <Link href={`/invoices/${estimate.deposit.invoice.id}`}>
                <Button size="sm" variant="secondary">
                  {estimate.deposit.invoice.status === "paid" ? "Entrada paga" : "Abrir fatura da entrada"}
                </Button>
              </Link>
            ) : null}
          </div>
        </Card>
      ) : null}
      <div className="mb-4 grid grid-cols-1 gap-2 sm:grid-cols-3" role="tablist" aria-label="Opções do orçamento">
        {estimate.options.map((option) => (
          <button key={option.id} role="tab" aria-selected={active?.id === option.id} onClick={() => setActiveId(option.id)} className={`rounded-xl border p-4 text-left ${active?.id === option.id ? "border-accent bg-accent/10" : "border-border bg-surface-100"}`}>
            <span className="block text-sm font-semibold text-fg">{option.label}</span>
            <span className="mt-1 block text-lg font-black text-fg">{formatMoney(option.total)}</span>
          </button>
        ))}
      </div>
      {active ? <OptionEditor estimateId={id} option={active} editable={editable} busy={busy} onChange={refreshAfter} discounts={discounts} discountsEnabled={discountsEnabled} /> : <Card><p className="py-10 text-center text-sm text-fg-muted">Este orçamento não possui opções.</p></Card>}
      {active && editable ? (
        <Card className="mt-4">
          <form className="grid gap-3 sm:grid-cols-[1fr_90px_130px_auto] sm:items-end" onSubmit={(event) => {
            event.preventDefault();
            const unitPrice = parseMoneyInput(price);
            const qty=Number(quantity);
            if(!description.trim()||unitPrice===null||!Number.isSafeInteger(qty)||qty<1||qty>2147483647||qty*unitPrice>2147483647){setError("Confira a descrição, a quantidade e o preço unitário.");return;}
            void refreshAfter(() => api.addEstimateOptionLine(id, active.id, { description:description.trim(), quantity:qty, unitPrice })).then(ok => { if(ok){setDescription(""); setQuantity("1"); setPrice("");} });
          }}>
            <label className="text-xs text-fg-muted">Serviço ou material<Input required value={description} onChange={(event) => setDescription(event.target.value)} /></label>
            <label className="text-xs text-fg-muted">Quantidade<Input required min="1" type="number" value={quantity} onChange={(event) => setQuantity(event.target.value)} /></label>
            <label className="text-xs text-fg-muted">Preço unitário ({billingCurrency()})<Input required inputMode="decimal" placeholder="0,00" type="text" value={price} onChange={(event) => setPrice(event.target.value)} /></label>
            <Button type="submit" disabled={busy}>Adicionar item</Button>
          </form>
        </Card>
      ) : null}
      <MessageSendDialog
        open={emailOpen}
        onOpenChange={setEmailOpen}
        kind="estimate"
        documentId={id}
        title={`Enviar orçamento ${estimate.number} por e-mail`}
        description="Envia o orçamento ao cliente usando o modelo de mensagem configurado."
      />
    </div>
  );
}

function OptionEditor({ estimateId, option, editable, busy, onChange, discounts, discountsEnabled }: {
  estimateId: string;
  option: EstimateOption;
  editable: boolean;
  busy: boolean;
  onChange: (action: () => Promise<unknown>) => Promise<boolean>;
  discounts: BusinessSettingsDTO["taxes"]["discounts"];
  discountsEnabled: boolean;
}) {
  const pricing = option.pricing;
  return <Card>
    <div className="mb-4 flex items-center justify-between"><h2 className="text-base font-semibold text-fg">{option.label}</h2><strong>{formatMoney(option.total)}</strong></div>
    {option.lineItems.length === 0 ? <p className="py-8 text-center text-sm text-fg-muted">Nenhum serviço ou material nesta opção.</p> : <div className="grid gap-2">{option.lineItems.map((line) => (
      <div key={line.id} className="grid grid-cols-[1fr_auto] items-center gap-3 rounded-lg bg-surface-200 p-3">
        <div><p className="text-sm text-fg">{line.description}</p><p className="text-xs text-fg-muted">{line.quantity} × {formatMoney(line.unitPrice)} = {formatMoney(line.quantity * line.unitPrice)}</p></div>
        {editable ? <div className="flex gap-2">
          <Button size="sm" variant="secondary" disabled={busy} onClick={() => {
            const description = window.prompt("Serviço ou material", line.description)?.trim();
            if (!description) return;
            const quantityInput=window.prompt("Quantidade",String(line.quantity));
            if(quantityInput===null)return;
            const quantity=Number(quantityInput);
            const priceInput=window.prompt("Preço unitário ("+billingCurrency()+")",String(line.unitPrice/100));
            if(priceInput===null)return;
            const unitPrice=parseMoneyInput(priceInput);
            if(!Number.isSafeInteger(quantity)||quantity<1||quantity>2147483647||unitPrice===null||quantity*unitPrice>2147483647){window.alert("Confira a quantidade e o preço.");return;}
            void onChange(() => api.patchEstimateOptionLine(estimateId, option.id, line.id, { description, quantity, unitPrice }));
          }}>Editar</Button>
          <Button size="sm" variant="danger" disabled={busy} onClick={() => onChange(() => api.deleteEstimateOptionLine(estimateId, option.id, line.id))}>Remover</Button>
        </div> : null}
      </div>
    ))}</div>}
    {(pricing || (editable && discountsEnabled && discounts.length > 0)) && (
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {editable && discountsEnabled && discounts.length > 0 ? (
          <label className="grid gap-1.5 text-sm text-fg-muted">
            Desconto
            <select
              value={pricing?.discountId ?? ""}
              onChange={(event) => onChange(() => api.setEstimateOptionDiscount(estimateId, option.id, event.target.value || null))}
              className="h-10 rounded-lg border border-border bg-surface-200 px-3 text-sm text-fg"
            >
              <option value="">Sem desconto</option>
              {discounts.map((discount) => (
                <option key={discount.id} value={discount.id}>
                  {discount.name} · {discount.type === "fixed" ? formatMoney(discount.value) : `${discount.value / 100}%`}
                </option>
              ))}
            </select>
          </label>
        ) : null}
        {pricing ? (
          <div className="space-y-1 rounded-lg bg-surface-200 p-3 text-xs text-fg-muted sm:col-start-2">
            <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{formatMoney(pricing.subtotal)}</span></div>
            {pricing.discount > 0 && <div className="flex justify-between"><span>{pricing.discountLabel || "Desconto"}</span><span className="tabular-nums">-{formatMoney(pricing.discount)}</span></div>}
            {pricing.tax > 0 && <div className="flex justify-between"><span>{pricing.taxLabel || "Imposto"}</span><span className="tabular-nums">{formatMoney(pricing.tax)}</span></div>}
            <div className="flex justify-between font-semibold text-fg"><span>Total</span><span className="tabular-nums">{formatMoney(pricing.total)}</span></div>
          </div>
        ) : null}
      </div>
    )}
  </Card>;
}
