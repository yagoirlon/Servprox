"use client";

import { useState } from "react";
import Link from "next/link";
import { diagnosticsApi, type DiagnosticOutput } from "@/lib/diagnostics-api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function CompletionPanel({
  sessionId,
  initialStatus,
  initialDisposition,
  initialSummary,
}: {
  sessionId: string;
  initialStatus: string;
  initialDisposition?: string | null;
  initialSummary?: string | null;
}) {
  const [status, setStatus] = useState<"diagnosed" | "inconclusive" | "escalated" | "completed">(
    ["diagnosed", "inconclusive", "escalated", "completed"].includes(initialStatus)
      ? (initialStatus as "diagnosed" | "inconclusive" | "escalated" | "completed")
      : "diagnosed",
  );
  const [summary, setSummary] = useState(initialSummary ?? "");
  const [disposition, setDisposition] = useState(initialDisposition ?? "");
  const [output, setOutput] = useState<DiagnosticOutput | null>(null);
  const [estimateId, setEstimateId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function complete(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const generated = await diagnosticsApi.completeSession(sessionId, {
        status,
        summary,
        disposition,
      });
      setOutput(generated);
      setMessage("Parecer do diagnóstico salvo e o repasse técnico/cliente foi gerado.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }

  async function createEstimate() {
    setSaving(true);
    setMessage(null);
    try {
      const result = await diagnosticsApi.estimateHandoff(sessionId);
      setEstimateId(result.estimate.id);
      setMessage(result.created ? "Rascunho de orçamento criado a partir deste diagnóstico." : "Já existe um orçamento para este serviço.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="mt-6 border-accent/25">
      <CardHeader>
        <CardTitle>Concluir o repasse do diagnóstico</CardTitle>
        <p className="mt-1 text-sm text-fg-muted">
          Registre a conclusão defensável uma vez e use-a para o registro do técnico, a explicação ao cliente, o orçamento e o histórico do equipamento.
        </p>
      </CardHeader>
      <CardContent>
        <form onSubmit={complete} className="grid gap-5 xl:grid-cols-[.75fr_1.25fr]">
          <div className="space-y-4">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-fg-muted">Situação do parecer</span>
              <select
                value={status}
                onChange={(event) => setStatus(event.target.value as typeof status)}
                className="w-full rounded-lg border border-border bg-surface-200 px-3 py-2.5 text-sm text-fg"
              >
                <option value="diagnosed">Diagnosticado</option>
                <option value="inconclusive">Inconclusivo</option>
                <option value="escalated">Escalado</option>
                <option value="completed">Concluído</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-fg-muted">Recomendação de reparo ou escalonamento</span>
              <textarea
                value={disposition}
                onChange={(event) => setDisposition(event.target.value)}
                rows={5}
                required
                placeholder="Descreva o que a evidência registrada sustenta e o que deve acontecer em seguida."
                className="w-full rounded-lg border border-border bg-surface-200 px-3 py-2.5 text-sm text-fg placeholder:text-fg-dim"
              />
            </label>
          </div>

          <div className="space-y-4">
            <label className="block">
              <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-fg-muted">Resumo das constatações do técnico</span>
              <textarea
                value={summary}
                onChange={(event) => setSummary(event.target.value)}
                rows={9}
                required
                placeholder="Resuma a reclamação confirmada, as leituras relevantes, o circuito ou condição isolada, as limitações e a recomendação."
                className="w-full rounded-lg border border-border bg-surface-200 px-3 py-2.5 text-sm text-fg placeholder:text-fg-dim"
              />
            </label>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={saving || !summary.trim() || !disposition.trim()}>
                {saving ? "Salvando…" : "Salvar e gerar repasse"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={createEstimate}
                disabled={saving || !["diagnosed", "completed"].includes(status)}
              >
                Criar rascunho de orçamento
              </Button>
              {estimateId && (
                <Link href={`/estimates/${estimateId}`}>
                  <Button type="button" variant="secondary">Abrir orçamento</Button>
                </Link>
              )}
            </div>
          </div>
        </form>

        {message && (
          <p className="mt-4 rounded-lg border border-border bg-surface-200 p-3 text-sm text-fg-muted">{message}</p>
        )}

        {output && (
          <div className="mt-6 grid gap-4 lg:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface-200 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-accent">Registro do técnico</p>
              <p className="mt-3 text-sm text-fg">{output.technician.summary}</p>
              <p className="mt-3 text-xs text-fg-muted">{output.technician.readings.length} leitura(s) registrada(s) · {output.technician.disposition}</p>
            </div>
            <div className="rounded-xl border border-border bg-surface-200 p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-blue">Explicação para o cliente</p>
              <p className="mt-3 text-sm text-fg">{output.customer.finding}</p>
              <p className="mt-3 text-xs text-fg-muted">Recomendação: {output.customer.recommendation}</p>
              {output.customer.limitation && <p className="mt-2 text-xs text-yellow">{output.customer.limitation}</p>}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
