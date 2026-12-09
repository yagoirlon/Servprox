import { diagnosticLabel } from "@/lib/diagnostic-label";
import Link from "next/link";
import { serverRequest } from "@/lib/server-api";
import { type CoverageResponse } from "@/lib/diagnostics-api";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const EMPTY: CoverageResponse = {
  workflows: [],
  demand: { totalSessions: 0, unsupportedOrUnresolved: 0, blocked: 0, escalated: 0 },
};

function tone(status: string) {
  if (["published", "validated"].includes(status)) return "bg-green/10 text-green";
  if (["suspended", "unsupported"].includes(status)) return "bg-red/10 text-red";
  if (["pilot", "experimental"].includes(status)) return "bg-yellow/10 text-yellow";
  return "bg-surface-400 text-fg-muted";
}

export default async function CoveragePage() {
  let coverage = EMPTY;
  let error: string | null = null;
  try {
    coverage = await serverRequest<CoverageResponse>("/api/diagnostics/coverage");
  } catch (caught) {
    error = caught instanceof Error ? caught.message : String(caught);
  }

  const validated = coverage.workflows.filter(
    (workflow) => workflow.lifecycleStatus === "published" && workflow.supportStatus === "validated",
  ).length;
  const held = coverage.workflows.filter((workflow) => workflow.lifecycleStatus === "suspended").length;

  return (
    <div>
      <PageHeader
        title="Cobertura e qualidade"
        description="Consulte a cobertura técnica, a demanda não atendida e os procedimentos que precisam de revisão."
        actions={
          <Link href="/diagnostics">
            <Button variant="secondary" size="sm">Voltar aos diagnósticos</Button>
          </Link>
        }
      />

      {error && (
        <Card className="mb-6 border-yellow/30 bg-yellow/5">
          <CardContent className="pt-5 text-sm text-yellow">{error}</CardContent>
        </Card>
      )}

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-6">
        {[
          ["Validado", validated, "text-green"],
          ["Piloto / experimental", coverage.workflows.length - validated - held, "text-yellow"],
          ["Suspenso", held, "text-red"],
          ["Sessões", coverage.demand.totalSessions, "text-blue"],
          ["Exige cobertura", coverage.demand.unsupportedOrUnresolved, "text-yellow"],
          ["Encaminhado", coverage.demand.escalated, "text-red"],
        ].map(([label, value, className]) => (
          <Card key={String(label)}>
            <CardContent className="p-4">
              <p className="text-[10px] uppercase tracking-wide text-fg-dim">{label}</p>
              <p className={`mt-1 text-2xl font-bold ${className}`}>{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_.65fr]">
        <Card>
          <CardHeader>
            <CardTitle>Situação da biblioteca de procedimentos</CardTitle>
          </CardHeader>
          <CardContent>
            {coverage.workflows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center">
                <p className="font-semibold text-fg">Nenhum procedimento de diagnóstico</p>
                <p className="mt-1 text-sm text-fg-muted">
                  A gestão de serviços permanece disponível. Adicione procedimentos validados antes de anunciar cobertura técnica.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {coverage.workflows.map((workflow) => (
                  <div key={workflow.id} className="rounded-xl border border-border bg-surface-200 p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-fg">{workflow.name}</p>
                        <p className="mt-1 text-xs text-fg-muted">
                          {[workflow.make, workflow.modelFamily, diagnosticLabel(workflow.productType)].filter(Boolean).join(" · ")}
                        </p>
                        <p className="mt-2 text-xs text-fg-dim">
                          Revisão da fonte: {workflow.sourceRevision || "não registrada"} · Versão {workflow.versionNumber}
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize ${tone(workflow.supportStatus)}`}>
                          {diagnosticLabel(workflow.supportStatus)}
                        </span>
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-semibold capitalize ${tone(workflow.lifecycleStatus)}`}>
                          {diagnosticLabel(workflow.lifecycleStatus)}
                        </span>
                      </div>
                    </div>
                    {workflow.limitations.length > 0 && (
                      <div className="mt-3 rounded-lg border border-yellow/20 bg-yellow/5 p-3">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-yellow">Limitações conhecidas</p>
                        <ul className="mt-1 space-y-1 text-xs text-fg-muted">
                          {workflow.limitations.map((limitation) => <li key={limitation}>• {limitation}</li>)}
                        </ul>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Critérios de publicação</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm text-fg-muted">
              <p>Rótulos precisos para o técnico</p>
              <p>Pontos de medição definidos</p>
              <p>Condição de operação correta</p>
              <p>Resultado esperado e interpretação</p>
              <p>Trajeto contínuo, sem trechos isolados</p>
              <p>Sem ramificações ou cruzamentos indevidos</p>
              <p>Revisão elétrica</p>
              <p>Auditoria visual do trajeto</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Regra de segurança</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm text-fg-muted">
                A demanda sem cobertura orienta a criação de novos procedimentos, mas nunca deve gerar um diagnóstico publicado automaticamente sem revisão.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
