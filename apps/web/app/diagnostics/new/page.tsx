"use client";

import { diagnosticLabel } from "@/lib/diagnostic-label";
import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";
import { diagnosticsApi, type DiagnosticWorkflow } from "@/lib/diagnostics-api";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Jobs = Awaited<ReturnType<typeof api.jobs>>;
type Equipment = Awaited<ReturnType<typeof api.equipment>>;

export default function NewDiagnosticPage() {
  const router = useRouter();
  const [jobs, setJobs] = useState<Jobs>([]);
  const [equipment, setEquipment] = useState<Equipment>([]);
  const [workflows, setWorkflows] = useState<DiagnosticWorkflow[]>([]);
  const [jobId, setJobId] = useState("");
  const [equipmentId, setEquipmentId] = useState("");
  const [workflowId, setWorkflowId] = useState("");
  const [complaint, setComplaint] = useState("");
  const [observation, setObservation] = useState("");
  const [errorCodes, setErrorCodes] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.jobs(), api.equipment(), diagnosticsApi.workflows()])
      .then(([jobRows, equipmentRows, workflowRows]) => {
        if (cancelled) return;
        setJobs(jobRows);
        setEquipment(equipmentRows);
        setWorkflows(
          workflowRows.filter(
            (workflow) =>
              workflow.lifecycleStatus === "published" ||
              workflow.lifecycleStatus === "pilot" ||
              workflow.supportStatus === "experimental",
          ),
        );
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : String(caught)))
      .finally(() => setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const selectedJob = useMemo(() => jobs.find((job) => job.id === jobId), [jobs, jobId]);
  const eligibleEquipment = useMemo(() => {
    if (!selectedJob) return equipment;
    return equipment.filter((item) => item.customerId === selectedJob.customerId);
  }, [equipment, selectedJob]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (!jobId || !equipmentId) {
      setError("Selecione o serviço e o equipamento correto antes de iniciar o diagnóstico.");
      return;
    }

    setSaving(true);
    try {
      const session = await diagnosticsApi.createSession({
        jobId,
        equipmentId,
        ...(workflowId ? { workflowId } : {}),
        customerComplaint: complaint || undefined,
        technicianObservation: observation || undefined,
        errorCodes: errorCodes
          .split(",")
          .map((code) => code.trim())
          .filter(Boolean),
      });
      router.push(`/diagnostics/${session.id}`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        title="Iniciar diagnóstico"
        description="Vincule a ordem de serviço ao equipamento correto e ao procedimento aplicável antes dos testes."
        actions={
          <Link href="/diagnostics">
            <Button variant="secondary" size="sm">Cancelar</Button>
          </Link>
        }
      />

      <form onSubmit={submit} className="grid gap-6 xl:grid-cols-[1fr_.72fr]">
        <Card>
          <CardHeader><CardTitle>Dados do atendimento</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            {loading ? (
              <p className="text-sm text-fg-muted">Carregando serviços, equipamentos e procedimentos…</p>
            ) : (
              <>
                <label className="block">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-fg-muted">Serviço atribuído</span>
                  <select
                    value={jobId}
                    onChange={(event) => {
                      setJobId(event.target.value);
                      setEquipmentId("");
                    }}
                    className="w-full rounded-lg border border-border bg-surface-200 px-3 py-2.5 text-sm text-fg"
                    required
                  >
                    <option value="">Selecione um serviço</option>
                    {jobs
                      .filter((job) => !["completed", "canceled"].includes(job.status))
                      .map((job) => (
                        <option key={job.id} value={job.id}>{job.title} · {diagnosticLabel(job.status)}</option>
                      ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-fg-muted">Equipamento específico</span>
                  <select
                    value={equipmentId}
                    onChange={(event) => setEquipmentId(event.target.value)}
                    className="w-full rounded-lg border border-border bg-surface-200 px-3 py-2.5 text-sm text-fg"
                    required
                    disabled={!jobId}
                  >
                    <option value="">Selecione modelo e número de série</option>
                    {eligibleEquipment.map((item) => (
                      <option key={item.id} value={item.id}>
                        {[item.make, item.model, item.serialNumber && `S/N ${item.serialNumber}`]
                          .filter(Boolean)
                          .join(" · ") || item.type}
                      </option>
                    ))}
                  </select>
                  {jobId && eligibleEquipment.length === 0 && (
                    <span className="mt-2 block text-xs text-yellow">
                      Não há equipamento vinculado ao cliente. Cadastre o equipamento no perfil do cliente.
                    </span>
                  )}
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-fg-muted">Procedimento validado</span>
                  <select
                    value={workflowId}
                    onChange={(event) => setWorkflowId(event.target.value)}
                    className="w-full rounded-lg border border-border bg-surface-200 px-3 py-2.5 text-sm text-fg"
                  >
                    <option value="">Nenhum procedimento compatível — identificação ou cobertura necessária</option>
                    {workflows.map((workflow) => (
                      <option key={workflow.id} value={workflow.id}>
                        {workflow.name} · {diagnosticLabel(workflow.supportStatus)} · v{workflow.versionNumber}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-fg-muted">Problema relatado pelo cliente</span>
                  <textarea
                    value={complaint}
                    onChange={(event) => setComplaint(event.target.value)}
                    rows={3}
                    placeholder="O que o cliente relatou, em suas próprias palavras?"
                    className="w-full rounded-lg border border-border bg-surface-200 px-3 py-2.5 text-sm text-fg placeholder:text-fg-dim"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-fg-muted">Observação do técnico</span>
                  <textarea
                    value={observation}
                    onChange={(event) => setObservation(event.target.value)}
                    rows={3}
                    placeholder="O que foi observado no equipamento?"
                    className="w-full rounded-lg border border-border bg-surface-200 px-3 py-2.5 text-sm text-fg placeholder:text-fg-dim"
                  />
                </label>

                <label className="block">
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-fg-muted">Códigos de erro</span>
                  <Input
                    value={errorCodes}
                    onChange={(event) => setErrorCodes(event.target.value)}
                    placeholder="F6E0, F2E1"
                  />
                  <span className="mt-1 block text-xs text-fg-dim">Separe os códigos por vírgulas.</span>
                </label>
              </>
            )}

            {error && <p className="rounded-lg border border-red/30 bg-red/5 p-3 text-sm text-red">{error}</p>}

            <Button type="submit" disabled={saving || loading || !jobId || !equipmentId}>
              {saving ? "Iniciando…" : workflowId ? "Iniciar procedimento validado" : "Criar sessão pendente de diagnóstico"}
            </Button>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader><CardTitle>Verificação de aplicabilidade</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm text-fg-muted">
              <p>Confirme o modelo e o número de série antes de considerar um procedimento aplicável.</p>
              <p>A ausência de um procedimento não é um erro: indica que é necessário verificar a cobertura técnica.</p>
              <p>Procedimentos experimentais e piloto devem permanecer claramente identificados durante o atendimento.</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader><CardTitle>Limites de segurança</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm text-fg-muted">
                A ServProx, com base no OpenFieldPro, destina-se a técnicos qualificados. A verificação deve definir o estado de alimentação,
                a condição de operação, o modo do instrumento de medição, os pontos exatos e as condições de interrupção.
              </p>
            </CardContent>
          </Card>
        </div>
      </form>
    </div>
  );
}
