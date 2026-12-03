import Link from "next/link";
import { JobPhotoGallery } from "./job-photo-gallery";
import { serverApi } from "@/lib/server-api";
import type { DiagnosticSessionListItem } from "@/lib/diagnostics-api";
import { formatMoney } from "@ofp/shared";
import type { ActivityDTO, CustomerDTO, JobDTO } from "@ofp/shared";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { JobStatusBadge, InvoiceStatusBadge } from "@/components/status-badge";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

interface Appointment {
  id: string;
  jobId: string;
  technicianId: string | null;
  startsAt: string;
  endsAt: string;
}

interface Invoice {
  id: string;
  jobId: string;
  number: string;
  status: "draft" | "sent" | "paid" | "void";
  total: number;
}

interface LineItem {
  id: string;
  jobId: string;
  description: string;
  quantity: number;
  unitPrice: number;
  unitCost: number;
  createdAt: string;
}

function diagnosticTone(status: string) {
  if (["blocked", "escalated"].includes(status)) return "border-red/30 bg-red/5 text-red";
  if (["diagnosed", "completed"].includes(status)) return "border-green/30 bg-green/5 text-green";
  if (["workflow_ready", "testing"].includes(status)) return "border-blue/30 bg-blue/5 text-blue";
  return "border-yellow/30 bg-yellow/5 text-yellow";
}

export default async function JobDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: jobId } = await params;

  let job: JobDTO | null = null;
  let jobLoadFailed = false;
  try {
    job = await serverApi.job(jobId);
  } catch {
    jobLoadFailed = true;
  }

  const [activities, appointments, invoices, customers, lineItems, diagnosticRows] =
    await Promise.all([
      serverApi.activities({ jobId }).catch(() => [] as ActivityDTO[]),
      serverApi.appointments().catch(() => [] as Appointment[]),
      serverApi.invoices().catch(() => [] as Invoice[]),
      serverApi.customers().catch(() => [] as CustomerDTO[]),
      serverApi.lineItems(jobId).catch(() => [] as LineItem[]),
      serverApi.diagnosticSessions({ jobId }).catch(() => [] as DiagnosticSessionListItem[]),
    ]);

  const customer = job ? customers.find((item) => item.id === job.customerId) : null;
  const jobAppointments = appointments.filter((item) => item.jobId === jobId);
  const jobInvoices = invoices.filter((item) => item.jobId === jobId);
  const diagnostic = diagnosticRows[0] ?? null;

  return (
    <div>
      {jobLoadFailed ? (
        <PageHeader title="Não foi possível carregar o serviço" description="A ordem de serviço está indisponível ou você não possui autorização para visualizá-la." />
      ) : !job ? (
        <PageHeader title="Serviço não encontrado" description={`Esta ordem de serviço não foi encontrada na empresa.`} />
      ) : (
        <PageHeader
          title={job.title}
          description={
            <span className="inline-flex flex-wrap items-center gap-2">
              <JobStatusBadge status={job.status} />
              {customer && (
                <>
                  <span className="text-fg-dim">·</span>
                  <Link href={`/customers/${customer.id}`} className="text-fg-link hover:text-fg">
                    {customer.name}
                  </Link>
                </>
              )}
              {job.scheduledAt && (
                <>
                  <span className="text-fg-dim">·</span>
                  <span>
                    {new Date(job.scheduledAt).toLocaleString("pt-BR", {
                      weekday: "short",
                      month: "short",
                      day: "numeric",
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </>
              )}
            </span>
          }
          actions={
            <div className="flex flex-wrap gap-2">
              {diagnostic ? (
                <Link href={`/diagnostics/${diagnostic.session.id}`}>
                  <Button size="sm">Continuar registro técnico</Button>
                </Link>
              ) : (
                <Link href="/diagnostics/new">
                  <Button size="sm">Adicionar registro técnico</Button>
                </Link>
              )}
              {customer && (
                <Link href={`/customers/${customer.id}`}>
                  <Button variant="secondary" size="sm">Cliente</Button>
                </Link>
              )}
              <Link href="/closeout">
                <Button variant="secondary" size="sm">Finalização</Button>
              </Link>
            </div>
          }
        />
      )}

      {!job ? (
        <Card>
          <EmptyState title="Nenhum dado do serviço" description="Verifique a ordem de serviço, a sessão ou a conexão com o servidor." />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1.15fr_.85fr]">
          <div className="space-y-6">
            <JobPhotoGallery key={jobId} jobId={jobId} />
            <Card>
              <CardHeader><CardTitle>Detalhes do serviço</CardTitle></CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl bg-surface-200 p-4">
                  <p className="text-xs text-fg-muted">Status</p>
                  <div className="mt-2"><JobStatusBadge status={job.status} /></div>
                </div>
                <div className="rounded-xl bg-surface-200 p-4">
                  <p className="text-xs text-fg-muted">Valor total</p>
                  <p className="mt-2 text-xl font-bold text-fg">{formatMoney(job.total)}</p>
                </div>
                <div className="rounded-xl bg-surface-200 p-4">
                  <p className="text-xs text-fg-muted">Criado em</p>
                  <p className="mt-2 text-sm text-fg">{new Date(job.createdAt).toLocaleDateString("pt-BR")}</p>
                </div>
                <div className="rounded-xl bg-surface-200 p-4">
                  <p className="text-xs text-fg-muted">Agendado para</p>
                  <p className="mt-2 text-sm text-fg">{job.scheduledAt ? new Date(job.scheduledAt).toLocaleString("pt-BR") : "Não agendado"}</p>
                </div>
                {job.description && (
                  <div className="rounded-xl bg-surface-200 p-4 sm:col-span-2">
                    <p className="text-xs text-fg-muted">Solicitação do cliente e observações de acesso</p>
                    <p className="mt-2 whitespace-pre-wrap text-sm text-fg">{job.description}</p>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className={diagnostic ? "border-accent/25" : "border-border"}>
              <CardHeader className="flex-row items-start justify-between">
                <div>
                  <CardTitle>Registro técnico complementar</CardTitle>
                  <CardDescription>Mantenha as evidências técnicas vinculadas à ordem de serviço, sem alterar o faturamento ou o status.</CardDescription>
                </div>
                {diagnostic && (
                  <span className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold capitalize ${diagnosticTone(diagnostic.session.status)}`}>
                    {diagnostic.session.status.replaceAll("_", " ")}
                  </span>
                )}
              </CardHeader>
              <CardContent>
                {diagnostic ? (
                  <div className="space-y-4">
                    <div className="rounded-xl border border-border bg-surface-200 p-4">
                      <p className="text-lg font-bold text-fg">
                        {[diagnostic.equipment.make, diagnostic.equipment.model].filter(Boolean).join(" ") || diagnostic.equipment.type}
                      </p>
                      <p className="mt-1 text-xs text-fg-muted">
                        {diagnostic.equipment.serialNumber ? `Número de série ${diagnostic.equipment.serialNumber}` : "Número de série não informado"}
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-border bg-surface-200 p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-fg-dim">Solicitação do cliente</p>
                        <p className="mt-2 text-sm text-fg">{diagnostic.session.customerComplaint || "Não informado"}</p>
                      </div>
                      <div className="rounded-xl border border-border bg-surface-200 p-4">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-fg-dim">Procedimento aplicável</p>
                        <p className="mt-2 text-sm text-fg">{diagnostic.workflow?.name || "Procedimento necessário"}</p>
                      </div>
                    </div>
                    <Link href={`/diagnostics/${diagnostic.session.id}`}>
                      <Button>{diagnostic.session.status === "completed" ? "Revisar registro técnico" : "Abrir procedimento técnico"}</Button>
                    </Link>
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-border p-8 text-center">
                    <p className="font-semibold text-fg">Nenhum registro técnico vinculado</p>
                    <p className="mt-1 text-sm text-fg-muted">Adicione um registro quando modelo, número de série, medições ou evidências forem relevantes.</p>
                    <Link href="/diagnostics/new" className="mt-4 inline-flex">
                      <Button size="sm">Adicionar registro técnico</Button>
                    </Link>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle>Histórico</CardTitle>
                <span className="text-xs text-fg-dim">{activities.length}</span>
              </CardHeader>
              <CardContent>
                {activities.length === 0 ? (
                  <p className="py-6 text-center text-sm text-fg-muted">Nenhuma atividade registrada para este serviço.</p>
                ) : (
                  <div className="relative space-y-4 border-l-2 border-surface-400 pl-4">
                    {activities.map((activity) => (
                      <div key={activity.id} className="relative">
                        <div className="absolute -left-[25px] top-1 h-3 w-3 rounded-full border-2 border-surface-300 bg-surface-500" />
                        <p className="text-sm text-fg">{activity.summary}</p>
                        <p className="mt-0.5 text-xs text-fg-dim">{new Date(activity.createdAt).toLocaleString("pt-BR")}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6">
            {customer && (
              <Card>
                <CardHeader><CardTitle>Cliente</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <Link href={`/customers/${customer.id}`} className="font-semibold text-fg-link">{customer.name}</Link>
                  {customer.email && <p className="text-xs text-fg-muted">{customer.email}</p>}
                  {customer.phone && <p className="text-xs text-fg-muted">{customer.phone}</p>}
                  <p className="border-t border-border pt-3 text-xs text-fg-dim">Cliente desde {new Date(customer.createdAt).toLocaleDateString("pt-BR")}</p>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle>Agendamentos</CardTitle>
                <CardDescription>{jobAppointments.length ? `${jobAppointments.length} agendamento(s)` : "Ainda não agendado"}</CardDescription>
              </CardHeader>
              <CardContent>
                {jobAppointments.length === 0 ? (
                  <Link href="/schedule"><Button variant="secondary" size="sm" className="w-full">Agendar serviço</Button></Link>
                ) : (
                  <div className="space-y-2">
                    {jobAppointments.map((appointment) => (
                      <div key={appointment.id} className="rounded-lg bg-surface-200 p-3">
                        <p className="text-sm font-semibold text-fg">{new Date(appointment.startsAt).toLocaleString("pt-BR")}</p>
                        <p className="mt-1 text-xs text-fg-dim">até {new Date(appointment.endsAt).toLocaleString("pt-BR")}</p>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Faturas</CardTitle>
                <CardDescription>{jobInvoices.length ? `${jobInvoices.length} fatura(s)` : "Nenhuma fatura"}</CardDescription>
              </CardHeader>
              <CardContent>
                {jobInvoices.length === 0 ? (
                  <p className="py-4 text-center text-sm text-fg-muted">Crie a fatura na finalização após definir os valores.</p>
                ) : (
                  <div className="space-y-2">
                    {jobInvoices.map((invoice) => (
                      <Link key={invoice.id} href={`/invoices/${invoice.id}`} className="flex items-center justify-between rounded-lg bg-surface-200 p-3 no-underline hover:bg-surface-300">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-fg-link">{invoice.number}</span>
                          <InvoiceStatusBadge status={invoice.status} />
                        </div>
                        <span className="text-sm text-fg-muted">{formatMoney(invoice.total)}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Itens do serviço</CardTitle>
                <CardDescription>{lineItems.length ? `${lineItems.length} ${lineItems.length === 1 ? "item" : "itens"}` : "Nenhum item cadastrado"}</CardDescription>
              </CardHeader>
              <CardContent>
                {lineItems.length === 0 ? (
                  <p className="py-4 text-center text-sm text-fg-muted">No line items for this job.</p>
                ) : (
                  <div className="space-y-2">
                    {lineItems.map((item) => (
                      <div key={item.id} className="flex items-center justify-between rounded-lg bg-surface-200 p-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm text-fg">{item.description}</p>
                          <p className="mt-0.5 text-xs text-fg-dim">{item.quantity} × {formatMoney(item.unitPrice)}</p>
                        </div>
                        <span className="ml-3 shrink-0 text-sm font-semibold text-fg">{formatMoney(item.quantity * item.unitPrice)}</span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between rounded-lg border border-accent/20 bg-accent/5 p-3">
                      <span className="text-sm font-medium text-fg">Total do serviço</span>
                      <span className="text-sm font-bold text-fg">{formatMoney(job.total)}</span>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
