"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { CustomerDTO, JobDTO, UserDTO } from "@ofp/shared";
import {
  formatPhoneBr,
  validateDocument,
  type DocumentType,
} from "@ofp/shared";
import { api } from "@/lib/api";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DocumentField } from "@/components/document-field";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

function localInputValue(date: Date) {
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60_000).toISOString().slice(0, 16);
}

async function createJob(body: {
  customerId: string;
  title: string;
  description?: string;
  status: "lead";
}) {
  const response = await fetch(`${BASE}/api/jobs`, {
    method: "POST",
    credentials: "include",
    headers: {
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!response.ok) {
    const message = await response.text().catch(() => "Não foi possível criar o serviço");
    throw new Error(message || "Não foi possível criar o serviço");
  }

  return response.json() as Promise<JobDTO>;
}

export default function NewJobPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerDTO[]>([]);
  const [technicians, setTechnicians] = useState<UserDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [customerMode, setCustomerMode] = useState<"existing" | "new">("existing");
  const [customerId, setCustomerId] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerDocumentType, setCustomerDocumentType] = useState<DocumentType | "">("");
  const [customerDocument, setCustomerDocument] = useState("");

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scheduleNow, setScheduleNow] = useState(true);
  const [startsAt, setStartsAt] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("90");
  const [technicianId, setTechnicianId] = useState("");
  const [arrivalWindowStart, setArrivalWindowStart] = useState("");
  const [arrivalWindowEnd, setArrivalWindowEnd] = useState("");

  // Atalhos de janela de chegada (Fase 4A): preenchem início/fim no dia do
  // agendamento. Sem data de início, não há dia para preencher.
  function applyWindowPreset(startHour: number, endHour: number) {
    if (!startsAt) return;
    const day = startsAt.slice(0, 10);
    const pad = (hour: number) => String(hour).padStart(2, "0");
    setArrivalWindowStart(`${day}T${pad(startHour)}:00`);
    setArrivalWindowEnd(`${day}T${pad(endHour)}:00`);
  }

  useEffect(() => {
    const date = new Date();
    date.setMinutes(0, 0, 0);
    date.setHours(date.getHours() + 1);
    setStartsAt(localInputValue(date));
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.customers(), api.users()])
      .then(([customerRows, userRows]) => {
        if (cancelled) return;
        setCustomers(customerRows);
        setTechnicians(userRows.filter((user) => user.active && ["technician", "owner"].includes(user.role)));
        setCustomerId(customerRows[0]?.id ?? "");
      })
      .catch((caught) => {
        if (!cancelled) setError(caught instanceof Error ? caught.message : String(caught));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);

    if (!title.trim()) {
      setError("Informe o título do serviço.");
      return;
    }
    if (customerMode === "existing" && !customerId) {
      setError("Selecione ou cadastre um cliente.");
      return;
    }
    if (customerMode === "new" && !customerName.trim()) {
      setError("Informe o nome do novo cliente.");
      return;
    }
    if (customerMode === "new") {
      const documentError = validateDocument(customerDocumentType || null, customerDocument);
      if (documentError) {
        setError(documentError);
        return;
      }
    }
    if (scheduleNow && !startsAt) {
      setError("Escolha a data e o horário de início.");
      return;
    }
    // Janela de chegada (Fase 4A): validação estrutural no cliente
    // (ambos-ou-nenhum, ordem, mesmo dia, contém o início). O horário
    // comercial fica com o servidor, que conhece as configurações da empresa.
    if (scheduleNow && (arrivalWindowStart || arrivalWindowEnd)) {
      if (!arrivalWindowStart || !arrivalWindowEnd) {
        setError("Informe o início e o fim da janela de chegada.");
        return;
      }
      const windowStart = new Date(arrivalWindowStart);
      const windowEnd = new Date(arrivalWindowEnd);
      const visitStart = new Date(startsAt);
      if (windowEnd <= windowStart) {
        setError("O fim da janela de chegada deve ser depois do início.");
        return;
      }
      if (
        windowStart.toDateString() !== visitStart.toDateString() ||
        windowEnd.toDateString() !== visitStart.toDateString()
      ) {
        setError("A janela de chegada deve ser no mesmo dia do agendamento.");
        return;
      }
      if (!(windowStart <= visitStart && visitStart < windowEnd)) {
        setError("A janela de chegada deve incluir o horário de início da visita.");
        return;
      }
    }

    setSaving(true);
    try {
      let resolvedCustomerId = customerId;
      if (customerMode === "new") {
        const customer = await api.createCustomer({
          name: customerName.trim(),
          email: customerEmail.trim() || undefined,
          phone: customerPhone.trim() || undefined,
          documentType: customerDocumentType || undefined,
          document: customerDocument || undefined,
        });
        resolvedCustomerId = customer.id;
      }

      // Create the commercial work order as a lead first. The appointment API
      // owns the transition to scheduled so a rejected conflict cannot leave a
      // scheduled job without a calendar visit.
      const job = await createJob({
        customerId: resolvedCustomerId,
        title: title.trim(),
        description: description.trim() || undefined,
        status: "lead",
      });

      if (scheduleNow) {
        const scheduledAt = new Date(startsAt).toISOString();
        const end = new Date(new Date(scheduledAt).getTime() + Number(durationMinutes) * 60_000);
        await api.createAppointment({
          jobId: job.id,
          technicianId: technicianId || undefined,
          startsAt: scheduledAt,
          endsAt: end.toISOString(),
          ...(arrivalWindowStart && arrivalWindowEnd
            ? {
                arrivalWindowStart: new Date(arrivalWindowStart).toISOString(),
                arrivalWindowEnd: new Date(arrivalWindowEnd).toISOString(),
              }
            : {}),
        });
      }

      router.push(`/jobs/${job.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl">
      <PageHeader
        title="Novo serviço"
        description="Crie a ordem de serviço, o cadastro do cliente e o agendamento em um só fluxo."
      />

      {error && (
        <div role="alert" className="mb-5 rounded-xl border border-red/30 bg-red/5 p-4 text-sm text-red">
          {error}
        </div>
      )}

      <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[1.1fr_.9fr]">
        <div className="space-y-5">
          <Card>
            <CardHeader>
              <CardTitle>Cliente</CardTitle>
              <p className="text-xs text-fg-muted">Vincule a um cliente existente ou cadastre um novo.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-100 p-1">
                {(["existing", "new"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCustomerMode(mode)}
                    className={`rounded-lg px-3 py-2 text-sm font-semibold capitalize ${
                      customerMode === mode ? "bg-accent text-white" : "text-fg-muted hover:text-fg"
                    }`}
                  >
                    {mode === "existing" ? "Cliente existente" : "Novo cliente"}
                  </button>
                ))}
              </div>

              {customerMode === "existing" ? (
                <div>
                  <label htmlFor="customer" className="mb-1.5 block text-xs font-semibold text-fg-muted">Cliente</label>
                  <select
                    id="customer"
                    value={customerId}
                    onChange={(event) => setCustomerId(event.target.value)}
                    disabled={loading}
                    className="h-11 w-full rounded-lg border border-border bg-surface-200 px-3 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                  >
                    <option value="">{loading ? "Carregando clientes…" : "Selecione um cliente"}</option>
                    {customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>{customer.name}</option>
                    ))}
                  </select>
                  {!loading && customers.length === 0 && (
                    <p className="mt-2 text-xs text-yellow">Nenhum cliente cadastrado. Escolha “Novo cliente” para criar um.</p>
                  )}
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label htmlFor="customer-name" className="mb-1.5 block text-xs font-semibold text-fg-muted">Nome do cliente</label>
                    <Input id="customer-name" value={customerName} onChange={(event) => setCustomerName(event.target.value)} placeholder="João Silva" />
                  </div>
                  <div>
                    <label htmlFor="customer-phone" className="mb-1.5 block text-xs font-semibold text-fg-muted">Telefone</label>
                    <Input id="customer-phone" value={customerPhone} onChange={(event) => setCustomerPhone(formatPhoneBr(event.target.value))} placeholder="(86) 99999-0000" />
                  </div>
                  <div>
                    <label htmlFor="customer-email" className="mb-1.5 block text-xs font-semibold text-fg-muted">E-mail</label>
                    <Input id="customer-email" type="email" value={customerEmail} onChange={(event) => setCustomerEmail(event.target.value)} placeholder="jordan@example.com" />
                  </div>
                  <div className="sm:col-span-2">
                    <DocumentField
                      documentType={customerDocumentType}
                      document={customerDocument}
                      onChange={(documentType, documentDigits) => {
                        setCustomerDocumentType(documentType);
                        setCustomerDocument(documentDigits);
                      }}
                      idPrefix="job-customer"
                    />
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Ordem de serviço</CardTitle>
              <p className="text-xs text-fg-muted">Registre a necessidade do cliente antes de atribuir ou agendar a visita.</p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <label htmlFor="job-title" className="mb-1.5 block text-xs font-semibold text-fg-muted">Título do serviço</label>
                <Input id="job-title" value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Máquina de lavar com vazamento" />
              </div>
              <div>
                <label htmlFor="job-description" className="mb-1.5 block text-xs font-semibold text-fg-muted">Problema relatado e observações de acesso</label>
                <textarea
                  id="job-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  rows={5}
                  placeholder="Descreva o problema, o contato preferido e as orientações de chegada."
                  className="w-full resize-y rounded-lg border border-border bg-surface-200 px-3 py-2 text-sm text-fg placeholder:text-fg-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-5">
          <Card>
            <CardHeader>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <CardTitle>Agendamento e distribuição</CardTitle>
                  <p className="mt-1 text-xs text-fg-muted">Desative o agendamento para criar um pedido sem data.</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={scheduleNow}
                  aria-label="Agendar este serviço"
                  onClick={() => setScheduleNow((value) => !value)}
                  className={`relative h-7 w-12 rounded-full transition-colors ${scheduleNow ? "bg-accent" : "bg-surface-400"}`}
                >
                  <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-transform ${scheduleNow ? "translate-x-6" : "translate-x-1"}`} />
                </button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {scheduleNow ? (
                <>
                  <div>
                    <label htmlFor="starts-at" className="mb-1.5 block text-xs font-semibold text-fg-muted">Data e horário de início</label>
                    <Input id="starts-at" type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                    <div>
                      <label htmlFor="duration" className="mb-1.5 block text-xs font-semibold text-fg-muted">Duração da visita</label>
                      <select id="duration" value={durationMinutes} onChange={(event) => setDurationMinutes(event.target.value)} className="h-11 w-full rounded-lg border border-border bg-surface-200 px-3 text-sm text-fg">
                        <option value="30">30 minutos</option>
                        <option value="60">1 hora</option>
                        <option value="90">1,5 hora</option>
                        <option value="120">2 horas</option>
                        <option value="180">3 horas</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="technician" className="mb-1.5 block text-xs font-semibold text-fg-muted">Técnico</label>
                      <select id="technician" value={technicianId} onChange={(event) => setTechnicianId(event.target.value)} className="h-11 w-full rounded-lg border border-border bg-surface-200 px-3 text-sm text-fg">
                        <option value="">Sem responsável</option>
                        {technicians.map((technician) => (
                          <option key={technician.id} value={technician.id}>{technician.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="rounded-xl border border-border bg-surface-100 p-3">
                    <p className="text-xs font-semibold text-fg-muted">Janela de chegada (opcional)</p>
                    <p className="mt-0.5 text-[11px] text-fg-dim">Avise ao cliente em qual período o técnico pode chegar.</p>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div>
                        <label htmlFor="arrival-window-start" className="mb-1.5 block text-xs font-semibold text-fg-muted">Início da janela</label>
                        <Input id="arrival-window-start" type="datetime-local" value={arrivalWindowStart} onChange={(event) => setArrivalWindowStart(event.target.value)} />
                      </div>
                      <div>
                        <label htmlFor="arrival-window-end" className="mb-1.5 block text-xs font-semibold text-fg-muted">Fim da janela</label>
                        <Input id="arrival-window-end" type="datetime-local" value={arrivalWindowEnd} onChange={(event) => setArrivalWindowEnd(event.target.value)} />
                      </div>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {([[8, 10], [10, 12], [13, 15], [15, 17]] as const).map(([from, to]) => (
                        <Button key={`${from}-${to}`} type="button" variant="secondary" size="sm" onClick={() => applyWindowPreset(from, to)}>
                          {from}h–{to}h
                        </Button>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-dashed border-border p-5 text-sm text-fg-muted">
                  O serviço entrará no funil como lead sem agendamento e poderá ser despachado depois.
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-accent/25 bg-accent/5">
            <CardContent className="space-y-3 pt-5">
              <p className="text-sm font-semibold text-fg">Próximos passos</p>
              <p className="text-xs leading-5 text-fg-muted">
                O Servprox cria o cliente quando necessário, cria a ordem de serviço, adiciona o agendamento quando marcado e abre o detalhe do serviço para orçamentos, anotações, fotos, faturas e pagamento.
              </p>
              <Button type="submit" className="w-full" disabled={saving || loading}>
                {saving ? "Criando serviço…" : scheduleNow ? "Criar e agendar serviço" : "Criar serviço sem agendamento"}
              </Button>
              <Button type="button" variant="secondary" className="w-full" onClick={() => router.back()} disabled={saving}>
                Cancelar
              </Button>
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
