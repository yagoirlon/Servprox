"use client";

import { useEffect, useState, useMemo } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { api, type InvoiceDetail, type InvoiceLineItem, type OrgSettingsDTO } from "@/lib/api";
import { billingCurrency, formatMoney, parseMoneyInput } from "@ofp/shared";
import type { JobDTO, CustomerDTO } from "@ofp/shared";
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { InvoiceStatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { MessageSendDialog } from "@/components/message-send-dialog";

interface Payment {
  id: string;
  orgId: string;
  invoiceId: string;
  amount: number;
  method: string;
  reference?: string | null;
  paidAt: string;
}

const PAYMENT_METHOD_LABELS: Record<string, string> = {
  manual: "Manual",
  card: "Cartão",
  cash: "Dinheiro",
  check: "Cheque",
};

export default function InvoiceDetailPage() {
  const params = useParams();
  const invoiceId = params.id as string;

  const [invoice, setInvoice] = useState<InvoiceDetail | null>(null);
  const [jobs, setJobs] = useState<JobDTO[]>([]);
  const [customers, setCustomers] = useState<CustomerDTO[]>([]);
  const [orgSettings, setOrgSettings] = useState<OrgSettingsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  // ── Action states ──
  const [actionError, setActionError] = useState<string | null>(null);
  const [submittingStatus, setSubmittingStatus] = useState<string | null>(null);

  // ── Confirm dialog ──
  const [confirmAction, setConfirmAction] = useState<"sent" | "paid" | "void" | null>(null);

  // ── Email send workflow ──
  const [emailOpen, setEmailOpen] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  // ── Payment modal ──
  const [showPayment, setShowPayment] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payMethod, setPayMethod] = useState("manual");
  const [paySubmitting, setPaySubmitting] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  // ── Line item editor (draft only) ──
  const [lineModal, setLineModal] = useState<{ mode: "add" } | { mode: "edit"; lineId: string } | null>(null);
  const [lineDescription, setLineDescription] = useState("");
  const [lineQuantity, setLineQuantity] = useState("1");
  const [linePrice, setLinePrice] = useState("");
  const [lineSubmitting, setLineSubmitting] = useState(false);
  const [lineError, setLineError] = useState<string | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // ── Escape key handler for dialogs ──
  useEffect(() => {
    if (!confirmAction && !showPayment && !lineModal && !emailOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setConfirmAction(null);
        setShowPayment(false);
        setLineModal(null);
        setEmailOpen(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [confirmAction, showPayment, lineModal, emailOpen]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [inv, jb, cust, org] = await Promise.all([
          api.invoice(invoiceId),
          api.jobs().catch(() => [] as JobDTO[]),
          api.customers().catch(() => [] as CustomerDTO[]),
          api.org().catch(() => null as OrgSettingsDTO | null),
        ]);
        if (!cancelled) {
          setInvoice(inv);
          setJobs(jb);
          setCustomers(cust);
          setOrgSettings(org);
        }
      } catch {
        if (!cancelled) setLoadFailed(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [invoiceId]);

  const job = useMemo(
    () => (invoice ? jobs.find((j) => j.id === invoice.jobId) : null),
    [invoice, jobs],
  );
  const customer = useMemo(
    () => (job ? customers.find((c) => c.id === job.customerId) : null),
    [job, customers],
  );

  const totalPaid = invoice
    ? invoice.payments.reduce((sum, p) => sum + p.amount, 0)
    : 0;
  const remaining = invoice ? invoice.total - totalPaid : 0;

  const paymentSettings = orgSettings?.businessSettings?.payments;
  const allowPartialPayments = paymentSettings?.allowPartialPayments !== false;
  const acceptedPaymentMethods = useMemo(() => {
    const methods: { value: string; label: string }[] = [{ value: "manual", label: "Manual" }];
    if (paymentSettings?.allowManualCash !== false) methods.push({ value: "cash", label: "Dinheiro" });
    if (paymentSettings?.allowManualCheck !== false) methods.push({ value: "check", label: "Cheque" });
    if (paymentSettings?.allowManualCard !== false) methods.push({ value: "card", label: "Cartão" });
    return methods;
  }, [paymentSettings]);

  // ── Status actions ──
  async function downloadPdf(regenerate = false) {
    if (regenerate && !window.confirm("Gerar uma nova versão do PDF com os dados e a moeda atuais? Guarde a cópia anterior se precisar do histórico.")) return;
    setDownloadingPdf(true);
    setActionError(null);
    try {
      if (regenerate) await api.regenerateInvoicePdf(invoiceId);
      const { blob, filename } = await api.invoicePdf(invoiceId);
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : "Não foi possível baixar o PDF");
    } finally {
      setDownloadingPdf(false);
    }
  }

  const handleStatusChange = async (status: "sent" | "void") => {
    if (!invoice) return;
    setSubmittingStatus(status);
    setActionError(null);
    try {
      const result = await api.updateInvoiceStatus(invoice.id, status);
      setInvoice((prev) => prev ? { ...prev, status: result.status as InvoiceDetail["status"] } : prev);
      setConfirmAction(null);
    } catch (e) {
      setActionError(String(e));
    } finally {
      setSubmittingStatus(null);
    }
  };

  const handleMarkPaid = async () => {
    if (!invoice || remaining <= 0) return;
    setSubmittingStatus("paid");
    setActionError(null);
    try {
      await api.recordPayment(invoice.id, {
        amount: remaining,
        method: "manual",
      });
      const refreshed = await api.invoice(invoiceId);
      setInvoice(refreshed);
      setConfirmAction(null);
    } catch (e) {
      setActionError(String(e));
    } finally {
      setSubmittingStatus(null);
    }
  };

  // ── Record payment ──
  const openPayment = () => {
    setPayAmount(String(Math.max(0, remaining / 100)));
    setPayMethod("manual");
    setPayError(null);
    setShowPayment(true);
  };

  const handleRecordPayment = async () => {
    if (!invoice) return;
    const cents = parseMoneyInput(payAmount);
    if (cents === null || cents <= 0) { setPayError("Informe um valor válido e maior que zero, sem separador de milhar."); return; }
    if (cents > remaining) {
      setPayError(`O valor não pode exceder o saldo de ${formatMoney(remaining)}.`);
      return;
    }
    setPaySubmitting(true);
    setPayError(null);
    try {
      await api.recordPayment(invoice.id, {
        amount: cents,
        method: payMethod,
      });
      // Refresh full invoice to get updated payments list
      const refreshed = await api.invoice(invoiceId);
      setInvoice(refreshed);
      setShowPayment(false);
      setPayAmount("");
    } catch (e) {
      setPayError(String(e));
    } finally {
      setPaySubmitting(false);
    }
  };

  // ── Line item editing (draft only) ──
  const openAddLine = () => {
    setLineDescription("");
    setLineQuantity("1");
    setLinePrice("");
    setLineError(null);
    setLineModal({ mode: "add" });
  };

  const openEditLine = (item: InvoiceLineItem) => {
    setLineDescription(item.description);
    setLineQuantity(String(item.quantity));
    setLinePrice((item.unitPrice / 100).toFixed(2));
    setLineError(null);
    setLineModal({ mode: "edit", lineId: item.id });
  };

  const handleSaveLine = async () => {
    if (!invoice || !lineModal) return;
    const description = lineDescription.trim();
    const quantity = Number(lineQuantity);
    const cents = parseMoneyInput(linePrice);
    if (!description) {
      setLineError("Informe a descrição.");
      return;
    }
    if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 2147483647) {
      setLineError("Informe uma quantidade inteira de pelo menos 1.");
      return;
    }
    if (cents === null || cents * quantity > 2147483647) {
      setLineError("Informe um preço válido e um subtotal dentro do limite permitido.");
      return;
    }
    setLineSubmitting(true);
    setLineError(null);
    try {
      if (lineModal.mode === "edit") {
        await api.updateInvoiceLine(invoice.id, lineModal.lineId, { description, quantity, unitPrice: cents });
      } else {
        await api.addInvoiceLine(invoice.id, { description, quantity, unitPrice: cents });
      }
      const refreshed = await api.invoice(invoiceId);
      setInvoice(refreshed);
      setLineModal(null);
    } catch (e) {
      setLineError(String(e));
    } finally {
      setLineSubmitting(false);
    }
  };

  const handleDeleteLine = async (lineId: string) => {
    if (!invoice) return;
    setDeleteError(null);
    try {
      await api.deleteInvoiceLine(invoice.id, lineId);
      setConfirmingDeleteId(null);
      const refreshed = await api.invoice(invoiceId);
      setInvoice(refreshed);
    } catch (e) {
      setDeleteError(String(e));
      setConfirmingDeleteId(null);
    }
  };

  // ── Loading ──
  if (loading) {
    return (
      <div>
        <div className="flex items-end justify-between mb-8">
          <div>
            <Skeleton className="h-8 w-32 mb-2" />
            <Skeleton className="h-4 w-48" />
          </div>
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="flex flex-col gap-6">
            <Skeleton className="h-64 rounded-xl" />
            <Skeleton className="h-40 rounded-xl" />
          </div>
          <div className="flex flex-col gap-6">
            <Skeleton className="h-64 rounded-xl" />
            <Skeleton className="h-40 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      {/* Confirm dialog backdrop + modal */}
      {confirmAction && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            onClick={() => setConfirmAction(null)}
          />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <Card className="w-full max-w-sm">
              <div className="p-6">
                <h3 className="text-base font-semibold text-fg mb-2">
                  {confirmAction === "sent" ? "Marcar como enviada?" : confirmAction === "paid" ? "Registrar pagamento?" : "Cancelar esta fatura?"}
                </h3>
                <p className="text-sm text-fg-muted mb-4">
                  {confirmAction === "sent"
                    ? `A fatura ${invoice?.number} será marcada como enviada ao cliente.`
                    : confirmAction === "paid"
                    ? `Registrar pagamento de ${formatMoney(Math.max(0, remaining))} na fatura ${invoice?.number} e marcá-la como paga.`
                    : `A fatura ${invoice?.number} será cancelada. Esta ação não pode ser desfeita.`}
                </p>
                {actionError && (
                  <p className="text-red text-xs mb-3 p-2 rounded bg-red/5">{actionError}</p>
                )}
                <div className="flex gap-2">
                  <Button
                    onClick={() => confirmAction === "paid" ? handleMarkPaid() : handleStatusChange(confirmAction as "sent" | "void")}
                    disabled={submittingStatus !== null}
                    variant={confirmAction === "void" ? "danger" : "default"}
                  >
                    {submittingStatus === confirmAction
                      ? (confirmAction === "void" ? "Cancelando..." : confirmAction === "paid" ? "Registrando..." : "Enviando...")
                      : (confirmAction === "void" ? "Sim, cancelar" : confirmAction === "paid" ? "Sim, registrar pagamento" : "Sim, marcar como enviada")}
                  </Button>
                  <Button variant="secondary" onClick={() => setConfirmAction(null)}>
                    Cancelar
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        </>
      )}

      {/* Payment modal */}
      {showPayment && invoice && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            onClick={() => setShowPayment(false)}
          />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <Card className="w-full max-w-sm">
              <form
                onSubmit={(e) => { e.preventDefault(); handleRecordPayment(); }}
                className="p-6"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-semibold text-fg">Registrar pagamento</h3>
                  <button
                    type="button"
                    onClick={() => setShowPayment(false)}
                    className="text-fg-muted hover:text-fg transition-colors cursor-pointer bg-transparent border-none text-lg leading-none"
                  >
                    ✕
                  </button>
                </div>

                {payError && (
                  <p className="text-red text-xs mb-3 p-2 rounded bg-red/5">{payError}</p>
                )}

                <p className="text-xs text-fg-muted mb-3">
                  Fatura {invoice.number} · Total {formatMoney(invoice.total)} · Saldo {formatMoney(Math.max(0, remaining))}
                </p>

                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-fg-muted mb-1.5">
                      Valor ({billingCurrency()}) *
                    </label>
                    <Input
                      type="text"
                      inputMode="decimal"
                      placeholder="0,00"
                      required
                      value={payAmount}
                      onChange={(e) => setPayAmount(e.target.value)}
                      disabled={!allowPartialPayments}
                      autoFocus
                    />
                    {!allowPartialPayments && (
                      <p className="text-xs text-fg-muted mt-1.5">
                        Pagamentos parciais desativados — o saldo integral deve ser pago de uma vez.
                      </p>
                    )}
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-fg-muted mb-1.5">
                      Forma de pagamento
                    </label>
                    <select
                      value={payMethod}
                      onChange={(e) => setPayMethod(e.target.value)}
                      className="h-10 w-full rounded-lg border border-border bg-surface-200 px-3 py-2 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 cursor-pointer"
                    >
                      {acceptedPaymentMethods.map((method) => (
                        <option key={method.value} value={method.value}>
                          {method.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex gap-2 mt-6">
                  <Button type="submit" disabled={paySubmitting || !payAmount}>
                    {paySubmitting ? "Registrando..." : "Registrar pagamento"}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setShowPayment(false)}>
                    Cancelar
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        </>
      )}

      {/* Line item editor modal */}
      {lineModal && invoice && (
        <>
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            onClick={() => setLineModal(null)}
          />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <Card className="w-full max-w-sm">
              <form
                onSubmit={(e) => { e.preventDefault(); handleSaveLine(); }}
                className="p-6"
              >
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-base font-semibold text-fg">
                    {lineModal.mode === "edit" ? "Editar item" : "Adicionar item"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setLineModal(null)}
                    className="text-fg-muted hover:text-fg transition-colors cursor-pointer bg-transparent border-none text-lg leading-none"
                  >
                    ✕
                  </button>
                </div>

                {lineError && (
                  <p className="text-red text-xs mb-3 p-2 rounded bg-red/5">{lineError}</p>
                )}

                <div className="space-y-4">
                  <div>
                    <label htmlFor="line-description" className="block text-xs font-semibold text-fg-muted mb-1.5">
                      Descrição *
                    </label>
                    <Input
                      id="line-description"
                      value={lineDescription}
                      onChange={(e) => setLineDescription(e.target.value)}
                      maxLength={500}
                      autoFocus
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="line-quantity" className="block text-xs font-semibold text-fg-muted mb-1.5">
                        Quantidade *
                      </label>
                      <Input
                        id="line-quantity"
                        type="number"
                        min={1}
                        step={1}
                        value={lineQuantity}
                        onChange={(e) => setLineQuantity(e.target.value)}
                      />
                    </div>
                    <div>
                      <label htmlFor="line-price" className="block text-xs font-semibold text-fg-muted mb-1.5">
                        Preço unitário ({billingCurrency()}) *
                      </label>
                      <Input
                        id="line-price"
                        type="text"
                        inputMode="decimal"
                        placeholder="0,00"
                        value={linePrice}
                        onChange={(e) => setLinePrice(e.target.value)}
                      />
                    </div>
                  </div>
                  <p className="text-xs text-fg-muted">
                    Subtotal: {formatMoney(
                      (parseMoneyInput(linePrice) ?? 0) * (Math.max(0, Math.floor(Number(lineQuantity)) || 0)),
                    )}
                  </p>
                </div>

                <div className="flex gap-2 mt-6">
                  <Button type="submit" disabled={lineSubmitting || !lineDescription.trim() || !linePrice}>
                    {lineSubmitting ? "Salvando..." : lineModal.mode === "edit" ? "Salvar alterações" : "Adicionar item"}
                  </Button>
                  <Button type="button" variant="secondary" onClick={() => setLineModal(null)}>
                    Cancelar
                  </Button>
                </div>
              </form>
            </Card>
          </div>
        </>
      )}

      {/* ── Header ── */}
      {loadFailed ? (
        <PageHeader title="Não foi possível carregar a fatura" description={`ID: ${invoiceId}`} />
      ) : !invoice ? (
        <PageHeader title="Fatura não encontrada" description={`Nenhuma fatura encontrada com o ID ${invoiceId}.`} />
      ) : (
        <PageHeader
          title={invoice.number}
          description={
            <span className="inline-flex items-center gap-2">
              <InvoiceStatusBadge status={invoice.status} />
              {job && (
                <>
                  <span className="text-fg-dim">·</span>
                  <Link
                    href={`/jobs/${job.id}`}
                    className="text-fg-link hover:text-fg transition-colors"
                  >
                    {job.title}
                  </Link>
                </>
              )}
              {customer && (
                <>
                  <span className="text-fg-dim">·</span>
                  <Link
                    href={`/customers/${customer.id}`}
                    className="text-fg-muted hover:text-fg transition-colors"
                  >
                    {customer.name}
                  </Link>
                </>
              )}
            </span>
          }
          actions={
            <div className="flex gap-2 flex-wrap">
              {(invoice.status === "draft" || invoice.status === "sent" || invoice.status === "paid") && (
                <><Button size="sm" variant="secondary" disabled={downloadingPdf} onClick={() => void downloadPdf()}>
                  {downloadingPdf ? "Preparando…" : "Baixar PDF"}
                </Button><Button size="sm" variant="secondary" disabled={downloadingPdf} onClick={() => void downloadPdf(true)}>Atualizar PDF</Button></>
              )}
              {(invoice.status === "draft" || invoice.status === "sent" || invoice.status === "paid") && (
                <Button size="sm" variant="secondary" onClick={() => setEmailOpen(true)}>
                  Enviar fatura por e-mail
                </Button>
              )}
              {invoice.status === "draft" && (
                <Button size="sm" onClick={() => setConfirmAction("sent")}>
                  Marcar como enviada
                </Button>
              )}
              {(invoice.status === "draft" || invoice.status === "sent") && (
                <Button size="sm" variant="danger" onClick={() => setConfirmAction("void")}>
                  Cancelar fatura
                </Button>
              )}
              {(invoice.status === "draft" || invoice.status === "sent") && remaining > 0 && (
                <Button size="sm" onClick={() => setConfirmAction("paid")}>
                  Registrar quitação
                </Button>
              )}
              {(invoice.status === "draft" || invoice.status === "sent" || (invoice.status === "paid" && remaining > 0)) && (
                <Button size="sm" variant="secondary" onClick={openPayment}>
                  Registrar pagamento
                </Button>
              )}
              {job && (
                <Link href={`/jobs/${job.id}`}>
                  <Button variant="secondary" size="sm">Ver serviço</Button>
                </Link>
              )}
            </div>
          }
        />
      )}

      {!invoice ? (
        <Card>
          <EmptyState
            title="Nenhum dado da fatura"
            description="Confira a fatura ou a conexão com a API."
          />
        </Card>
      ) : (
        <>
          {/* Status action bar */}
          {actionError && !confirmAction && (
            <Card className="mb-4 border-red/30 bg-red/5">
              <div className="flex items-center justify-between p-3">
                <p className="text-red text-sm">{actionError}</p>
                <button
                  onClick={() => setActionError(null)}
                  className="text-fg-muted hover:text-fg cursor-pointer bg-transparent border-none"
                >
                  ✕
                </button>
              </div>
            </Card>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Left column */}
            <div className="flex flex-col gap-6">
              {/* Invoice details */}
              <Card>
                <CardHeader>
                  <CardTitle>Detalhes da fatura</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-fg-muted">Situação</span>
                      <InvoiceStatusBadge status={invoice.status} />
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-fg-muted">Subtotal</span>
                      <span className="text-sm text-fg tabular-nums">
                        {formatMoney(invoice.pricing?.subtotal ?? invoice.total)}
                      </span>
                    </div>
                    {invoice.pricing && invoice.pricing.discount > 0 && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-fg-muted">{invoice.pricing.discountLabel || "Desconto"}</span>
                        <span className="text-sm text-fg tabular-nums">-{formatMoney(invoice.pricing.discount)}</span>
                      </div>
                    )}
                    {invoice.pricing && invoice.pricing.tax > 0 && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-fg-muted">{invoice.pricing.taxLabel || "Imposto"}</span>
                        <span className="text-sm text-fg tabular-nums">{formatMoney(invoice.pricing.tax)}</span>
                      </div>
                    )}
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-fg-muted">Total</span>
                      <span className="text-sm font-bold text-fg tabular-nums">
                        {formatMoney(invoice.total)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-fg-muted">Pago</span>
                      <span className="text-sm font-semibold text-green tabular-nums">
                        {formatMoney(totalPaid)}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-xs text-fg-muted">Saldo</span>
                      <span
                        className={`text-sm font-semibold tabular-nums ${
                          remaining <= 0 ? "text-green" : "text-yellow"
                        }`}
                      >
                        {formatMoney(Math.max(0, remaining))}
                      </span>
                    </div>
                    {invoice.dueAt && (
                      <div className="flex justify-between items-center pt-3 border-t border-border">
                        <span className="text-xs text-fg-muted">Vencimento</span>
                        <span className="text-sm text-fg">
                          {new Date(invoice.dueAt).toLocaleDateString("pt-BR", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </div>
                    )}
                    {invoice.createdAt && (
                      <div className="flex justify-between items-center">
                        <span className="text-xs text-fg-muted">Criada em</span>
                        <span className="text-sm text-fg">
                          {new Date(invoice.createdAt).toLocaleDateString("pt-BR", {
                            year: "numeric",
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>

              {/* Job & customer links */}
              {(job || customer) && (
                <Card>
                  <CardHeader>
                    <CardTitle>Vínculos</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-3">
                      {job && (
                        <div>
                          <p className="text-xs text-fg-muted mb-1">Serviço</p>
                          <Link
                            href={`/jobs/${job.id}`}
                            className="text-sm font-medium text-fg-link hover:text-fg transition-colors"
                          >
                            {job.title}
                          </Link>
                        </div>
                      )}
                      {customer && (
                        <div className="pt-2 border-t border-border">
                          <p className="text-xs text-fg-muted mb-1">Cliente</p>
                          <Link
                            href={`/customers/${customer.id}`}
                            className="text-sm font-medium text-fg-link hover:text-fg transition-colors"
                          >
                            {customer.name}
                          </Link>
                          {customer.email && (
                            <p className="text-xs text-fg-dim mt-1">{customer.email}</p>
                          )}
                          {customer.phone && (
                            <p className="text-xs text-fg-dim">{customer.phone}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )}
            </div>

            {/* Right column */}
            <div className="flex flex-col gap-6">
              {/* Line items */}
              <Card>
                <CardHeader>
                  <CardTitle>Itens da fatura</CardTitle>
                  <CardDescription>
                    {invoice.lineItems.length === 0
                      ? "Nenhum item"
                      : `${invoice.lineItems.length} item${invoice.lineItems.length !== 1 ? "s" : ""}`}
                    {invoice.status === "draft" ? " · Editável enquanto rascunho" : " · Bloqueada após o envio"}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {deleteError && (
                    <p className="text-red text-xs mb-3 p-2 rounded bg-red/5">{deleteError}</p>
                  )}
                  {invoice.lineItems.length === 0 ? (
                    <div className="py-4 text-center">
                      <p className="text-sm text-fg-muted">
                        {invoice.status === "draft"
                          ? "Adicione itens antes de enviar a fatura."
                          : "Nenhum item nesta fatura."}
                      </p>
                      {invoice.status === "draft" && (
                        <Button size="sm" variant="secondary" className="mt-3" onClick={openAddLine}>
                          Adicionar item
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1">
                      {invoice.lineItems.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between py-2 px-3 rounded-lg bg-surface-200"
                        >
                          <div className="flex-1 min-w-0">
                            <p className="text-sm text-fg truncate">{item.description}</p>
                            <p className="text-xs text-fg-dim mt-0.5">
                              {item.quantity} × {formatMoney(item.unitPrice)}
                            </p>
                          </div>
                          <span className="text-sm font-semibold text-fg tabular-nums shrink-0 ml-3">
                            {formatMoney(item.quantity * item.unitPrice)}
                          </span>
                          {invoice.status === "draft" && (
                            <span className="flex items-center gap-1 ml-3 shrink-0">
                              {confirmingDeleteId === item.id ? (
                                <>
                                  <Button size="sm" variant="danger" onClick={() => handleDeleteLine(item.id)}>
                                    Excluir
                                  </Button>
                                  <Button size="sm" variant="secondary" onClick={() => setConfirmingDeleteId(null)}>
                                    Manter
                                  </Button>
                                </>
                              ) : (
                                <>
                                  <Button size="sm" variant="secondary" onClick={() => openEditLine(item)}>
                                    Editar
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="danger"
                                    onClick={() => { setDeleteError(null); setConfirmingDeleteId(item.id); }}
                                  >
                                    Remover
                                  </Button>
                                </>
                              )}
                            </span>
                          )}
                        </div>
                      ))}
                      <div className="flex items-center justify-between py-2 px-3 mt-1 rounded-lg bg-accent/5 border border-accent/20">
                        <span className="text-sm font-medium text-fg">Total</span>
                        <span className="text-sm font-bold text-fg tabular-nums">
                          {formatMoney(invoice.total)}
                        </span>
                      </div>
                      {invoice.status === "draft" && (
                        <Button size="sm" variant="secondary" className="self-start mt-2" onClick={openAddLine}>
                          Adicionar item
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Payments */}
              <Card>
                <CardHeader>
                  <CardTitle>Pagamentos</CardTitle>
                  <CardDescription>
                    {invoice.payments.length === 0
                      ? "Nenhum pagamento"
                      : `${invoice.payments.length} pagamento${invoice.payments.length !== 1 ? "s" : ""}`}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {invoice.payments.length === 0 ? (
                    <p className="text-sm text-fg-muted py-4 text-center">
                      Nenhum pagamento registrado nesta fatura.
                    </p>
                  ) : (
                    <div className="flex flex-col gap-2">
                      {invoice.payments.map((p) => (
                        <div
                          key={p.id}
                          className="flex items-center justify-between p-2 rounded-lg bg-surface-200"
                        >
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-green tabular-nums">
                              +{formatMoney(p.amount)}
                            </span>
                            <span className="text-xs text-fg-muted capitalize">
                              {PAYMENT_METHOD_LABELS[p.method] ?? p.method}
                            </span>
                          </div>
                          <span className="text-xs text-fg-dim">
                            {new Date(p.paidAt).toLocaleDateString("pt-BR", {
                              month: "short",
                              day: "numeric",
                            })}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        </>
      )}

      {invoice && (
        <MessageSendDialog
          open={emailOpen}
          onOpenChange={setEmailOpen}
          kind="invoice"
          documentId={invoiceId}
          title={`Enviar fatura ${invoice.number} por e-mail`}
          description="Envia ao cliente uma cópia desta fatura utilizando as configurações do modelo de mensagem."
        />
      )}
    </div>
  );
}
