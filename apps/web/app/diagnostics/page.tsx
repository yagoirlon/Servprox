import { diagnosticLabel } from "@/lib/diagnostic-label";
import Link from "next/link";
import { serverRequest, serverApi } from "@/lib/server-api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/page-header";
import {
  type DiagnosticOverview,
  type DiagnosticSessionListItem,
} from "@/lib/diagnostics-api";

const EMPTY_OVERVIEW: DiagnosticOverview = {
  activeSessions: 0,
  blockedSessions: 0,
  unsupportedOrUnresolved: 0,
  publishedWorkflows: 0,
  pilotWorkflows: 0,
  openCorrections: 0,
  safetyCriticalCorrections: 0,
};

function statusLabel(status: string) {
  return diagnosticLabel(status);
}

function statusTone(status: string) {
  if (["blocked", "suspended"].includes(status)) return "border-red/30 bg-red/5 text-red";
  if (["diagnosed", "completed", "published"].includes(status)) {
    return "border-green/30 bg-green/5 text-green";
  }
  if (["workflow_ready", "testing"].includes(status)) return "border-blue/30 bg-blue/5 text-blue";
  return "border-border bg-surface-300 text-fg-muted";
}

export default async function DiagnosticsPage() {
  let overview = EMPTY_OVERVIEW;
  let sessions: DiagnosticSessionListItem[] = [];
  let apiError: string | null = null;

  try {
    [overview, sessions] = await Promise.all([serverRequest<DiagnosticOverview>("/api/diagnostics/overview"), serverApi.diagnosticSessions()]);
  } catch (error) {
    apiError = error instanceof Error ? error.message : String(error);
  }

  const active = sessions
    .filter((item) => !["completed", "inconclusive"].includes(item.session.status))
    .slice(0, 10);

  return (
    <div>
      <PageHeader
        title="Diagnósticos"
        description="Execute, registre e audite diagnósticos de equipamentos na própria ordem de serviço."
        actions={
          <div className="flex gap-2">
            <Link href="/coverage">
              <Button variant="secondary" size="sm">Cobertura e qualidade</Button>
            </Link>
            <Link href="/diagnostics/new">
              <Button size="sm">+ Iniciar diagnóstico</Button>
            </Link>
          </div>
        }
      />

      {apiError && (
        <Card className="mb-6 border-yellow/30 bg-yellow/5">
          <CardContent className="pt-5">
            <p className="text-sm font-semibold text-yellow">Servidor de diagnóstico indisponível</p>
            <p className="mt-1 text-xs text-fg-muted">
              {apiError}. Verifique a API e as migrações do banco antes de abrir sessões.
            </p>
          </CardContent>
        </Card>
      )}

      <div className="mb-8 grid grid-cols-2 gap-3 lg:grid-cols-4 xl:grid-cols-7">
        {[
          ["Ativos", overview.activeSessions, "text-blue"],
          ["Bloqueados", overview.blockedSessions, "text-yellow"],
          ["Exige cobertura", overview.unsupportedOrUnresolved, "text-yellow"],
          ["Publicados", overview.publishedWorkflows, "text-green"],
          ["Piloto", overview.pilotWorkflows, "text-blue"],
          ["Correções", overview.openCorrections, "text-yellow"],
          ["Bloqueios de segurança", overview.safetyCriticalCorrections, "text-red"],
        ].map(([label, value, tone]) => (
          <Card key={String(label)}>
            <CardContent className="p-4">
              <p className="text-[11px] uppercase tracking-wide text-fg-dim">{label}</p>
              <p className={`mt-1 text-2xl font-bold ${tone}`}>{value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 xl:grid-cols-[1.35fr_.65fr]">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Sessões de diagnóstico ativas</CardTitle>
              <p className="mt-1 text-xs text-fg-muted">
                Equipamento, problema relatado, situação do procedimento e próxima ação.
              </p>
            </div>
            <Link href="/jobs" className="text-xs text-fg-link">Ver serviços →</Link>
          </CardHeader>
          <CardContent>
            {active.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border p-8 text-center">
                <p className="font-semibold text-fg">Nenhuma sessão ativa</p>
                <p className="mt-1 text-sm text-fg-muted">
                  Comece por um serviço atribuído e vincule o equipamento correto antes dos testes.
                </p>
                <Link href="/diagnostics/new" className="mt-4 inline-flex">
                  <Button size="sm">Iniciar diagnóstico</Button>
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {active.map(({ session, equipment, workflow }) => (
                  <Link
                    key={session.id}
                    href={`/diagnostics/${session.id}`}
                    className="block rounded-xl border border-border bg-surface-200 p-4 no-underline transition-colors hover:bg-surface-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="font-semibold text-fg">
                          {[equipment.make, equipment.model].filter(Boolean).join(" ") || equipment.type}
                        </p>
                        <p className="mt-1 text-xs text-fg-muted">
                          {session.customerComplaint || "Problema não registrado"}
                        </p>
                        <p className="mt-2 text-xs text-fg-dim">
                          {workflow ? `${workflow.name} · v${session.workflowVersion ?? workflow.versionNumber}` : "Procedimento não definido"}
                        </p>
                      </div>
                      <span className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold capitalize ${statusTone(session.status)}`}>
                        {statusLabel(session.status)}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Regras de execução em campo</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm text-fg-muted">
              <p>1. Confirme modelo e número de série.</p>
              <p>2. Confirme a situação de suporte e a revisão do procedimento.</p>
              <p>3. Registre separadamente o relato do cliente e a observação do técnico.</p>
              <p>4. Faça uma verificação específica por vez.</p>
              <p>5. Registre a leitura real antes de seguir outra etapa.</p>
              <p>6. Interrompa o procedimento se não houver suporte ou segurança.</p>
            </CardContent>
          </Card>

          <Card className={overview.safetyCriticalCorrections > 0 ? "border-red/40" : ""}>
            <CardHeader><CardTitle>Critérios de validação</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm text-fg-muted">
                Verificações publicadas exigem pontos de medição exatos, condição de operação, resultado esperado,
                continuidade validada e auditoria visual aprovada.
              </p>
              {overview.safetyCriticalCorrections > 0 && (
                <p className="mt-3 rounded-lg bg-red/10 p-3 text-sm font-semibold text-red">
                  {overview.safetyCriticalCorrections} bloqueios críticos de segurança exigem revisão.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
