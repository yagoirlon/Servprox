"use client";

import { useEffect, useMemo, useState } from "react";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EmptyState } from "@/components/empty-state";
import { formatMoney, type ServicePlanDTO } from "@ofp/shared";

const BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { ...(init?.headers as Record<string, string>) };
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: { "content-type": "application/json", ...headers },
  });
  if (!res.ok) throw new Error(await res.text());
  const text = await res.text();
  return text ? (JSON.parse(text) as T) : (undefined as T);
}

const defaultBenefits = ["Agendamento prioritário", "Manutenções periódicas incluídas", "Lembretes de renovação"];

export default function ServicePlansPage() {
  const [plans, setPlans] = useState<ServicePlanDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: "Clube de manutenção",
    description: "Plano de manutenção recorrente com visitas incluídas e agendamento prioritário.",
    includedVisitsPerTerm: "2",
    termMonths: "12",
    price: "199",
    priorityScheduling: true,
    benefits: defaultBenefits.join("\n"),
  });

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<ServicePlanDTO[]>("/api/service-plans");
      setPlans(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Não foi possível carregar os planos de serviço");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const activeCount = useMemo(() => plans.filter((p) => p.active).length, [plans]);

  async function createPlan() {
    const priceCents = Math.round(Number.parseFloat(form.price || "0") * 100);
    await apiRequest<ServicePlanDTO>("/api/service-plans", {
      method: "POST",
      body: JSON.stringify({
        name: form.name.trim(),
        description: form.description.trim() || undefined,
        includedVisitsPerTerm: Number.parseInt(form.includedVisitsPerTerm || "0", 10),
        termMonths: Number.parseInt(form.termMonths || "12", 10),
        priceCents,
        priorityScheduling: form.priorityScheduling,
        benefits: form.benefits
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean),
      }),
    });
    setShowForm(false);
    await load();
  }

  return (
    <div>
      <PageHeader
        title="Planos de serviço"
        description={`${activeCount} ${activeCount === 1 ? "plano ativo" : "planos ativos"} · visitas incluídas, renovação e agendamento prioritário`}
        actions={
          <Button size="sm" onClick={() => setShowForm((v) => !v)}>
            ⊕ Novo plano
          </Button>
        }
      />

      {showForm && (
        <Card className="mb-5 border-accent/30">
          <div className="grid gap-4">
            <div>
              <h3 className="text-base font-semibold text-fg">Criar plano de serviço</h3>
              <p className="text-sm text-fg-muted mt-1">
                Configure visitas incluídas, lembretes, renovações e benefícios de prioridade.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="Nome do plano" />
              <Input value={form.price} onChange={(e) => setForm((f) => ({ ...f, price: e.target.value }))} type="number" min="0" step="0.01" placeholder="Preço" />
              <Input value={form.includedVisitsPerTerm} onChange={(e) => setForm((f) => ({ ...f, includedVisitsPerTerm: e.target.value }))} type="number" min="0" placeholder="Visitas incluídas" />
              <Input value={form.termMonths} onChange={(e) => setForm((f) => ({ ...f, termMonths: e.target.value }))} type="number" min="1" placeholder="Duração em meses" />
            </div>
            <Input value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} placeholder="Descrição" />
            <textarea
              value={form.benefits}
              onChange={(e) => setForm((f) => ({ ...f, benefits: e.target.value }))}
              className="min-h-24 rounded-lg border border-border bg-surface-200 px-3 py-2 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
              placeholder="Um benefício por linha"
            />
            <label className="flex items-center gap-2 text-sm text-fg-muted">
              <input
                type="checkbox"
                checked={form.priorityScheduling}
                onChange={(e) => setForm((f) => ({ ...f, priorityScheduling: e.target.checked }))}
              />
              Benefício de agendamento prioritário
            </label>
            <div className="flex gap-2">
              <Button onClick={createPlan} disabled={!form.name.trim()}>
                Criar plano
              </Button>
              <Button variant="secondary" onClick={() => setShowForm(false)}>
                Cancelar
              </Button>
            </div>
          </div>
        </Card>
      )}

      {error && (
        <Card className="mb-5 border-red/30 bg-red/5">
          <p className="text-sm text-red font-medium">Servidor de planos indisponível</p>
          <p className="text-xs text-fg-muted mt-1">{error}</p>
        </Card>
      )}

      {loading ? (
        <Card>
          <p className="text-sm text-fg-muted">Carregando planos...</p>
        </Card>
      ) : plans.length === 0 ? (
        <Card>
          <EmptyState title="Nenhum plano cadastrado" description="Crie um plano para acompanhar visitas, renovações e benefícios." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {plans.map((plan) => (
            <Card key={plan.id} className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-semibold text-fg">{plan.name === "Comfort Club" ? "Clube de manutenção" : plan.name}</h3>
                  {plan.description && <p className="text-sm text-fg-muted mt-1">{plan.description === "Recurring maintenance plan with included visits and priority scheduling." ? "Plano de manutenção recorrente com visitas incluídas e agendamento prioritário." : plan.description}</p>}
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${plan.active ? "bg-green/10 text-green" : "bg-surface-500 text-fg-muted"}`}>
                  {plan.active ? "Ativo" : "Inativo"}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div className="rounded-lg bg-surface-200 p-3">
                  <p className="text-fg-dim text-xs uppercase tracking-wide">Preço</p>
                  <p className="font-semibold text-fg mt-1">{formatMoney(plan.priceCents)}</p>
                </div>
                <div className="rounded-lg bg-surface-200 p-3">
                  <p className="text-fg-dim text-xs uppercase tracking-wide">Visitas</p>
                  <p className="font-semibold text-fg mt-1">{plan.includedVisitsPerTerm}</p>
                </div>
                <div className="rounded-lg bg-surface-200 p-3">
                  <p className="text-fg-dim text-xs uppercase tracking-wide">Vigência</p>
                  <p className="font-semibold text-fg mt-1">{plan.termMonths} meses</p>
                </div>
              </div>
              {plan.benefits?.length > 0 && (
                <ul className="grid gap-2 text-sm text-fg-muted">
                  {plan.benefits.map((benefit) => (
                    <li key={benefit} className="flex gap-2">
                      <span className="text-green">✓</span>
                      {({ "Priority scheduling": "Agendamento prioritário", "Included seasonal tune-ups": "Manutenções periódicas incluídas", "Renewal reminders": "Lembretes de renovação" } as Record<string, string>)[benefit] ?? benefit}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
