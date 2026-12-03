import Link from "next/link";
import { serverApi, serverRequest } from "@/lib/server-api";
import type { CustomerDTO } from "@ofp/shared";
import { formatMoney } from "@ofp/shared";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { JobStatusBadge } from "@/components/status-badge";
import { EditCustomerDialog } from "./edit-dialog";
import { CustomerEquipment } from "./customer-equipment";
import { CustomerServicePlans } from "./customer-service-plans";
import { CustomerPortalLinks } from "./customer-portal-links";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id: customerId } = await params;

  let customer: CustomerDTO | null = null;
  let customerLoadFailed = false;
  try {
    customer = await serverRequest<CustomerDTO>(`/api/customers/${encodeURIComponent(customerId)}`);
  } catch {
    customerLoadFailed = true;
  }

  if (!customer) return <div><PageHeader title="Cliente indisponível" description="Verifique sua sessão ou tente novamente." /><Link href="/customers">Voltar aos clientes</Link></div>;

  const [allJobs, timeline] = await Promise.all([
    serverApi.jobs().catch(() => []),
    serverApi.activities({ customerId }).catch(() => []),
  ]);
  const customerJobs = allJobs.filter((j) => j.customerId === customerId);

  return (
    <div>
      {customerLoadFailed ? (
        <PageHeader
          title="Não foi possível carregar o cliente"
          description={`ID: ${customerId}`}
        />
      ) : customer ? (
        <PageHeader
          title={customer.name}
          description={`${customer.email ?? "—"} · ${customer.phone ?? "—"} · cadastrado em ${new Date(customer.createdAt).toLocaleDateString("pt-BR")}`}
          actions={<EditCustomerDialog customer={customer} />}
        />
      ) : (
        <PageHeader title="Cliente não encontrado" description={`Cliente não encontrado nesta empresa.`} />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Jobs */}
        <Card>
          <CardHeader>
            <CardTitle>Serviços ({customerJobs.length})</CardTitle>
          </CardHeader>
          <CardContent>
            {customerJobs.length === 0 ? (
              <p className="text-sm text-fg-muted py-6 text-center">Nenhum serviço encontrado para este cliente.</p>
            ) : (
              <div className="flex flex-col gap-1">
                {customerJobs.map((j) => (
                  <Link
                    key={j.id}
                    href={`/jobs/${j.id}`}
                    className="flex items-center justify-between py-2.5 px-3 rounded-lg bg-surface-200 hover:bg-surface-400 transition-colors no-underline hover:no-underline"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <JobStatusBadge status={j.status} />
                      <span className="text-sm text-fg truncate">{j.title}</span>
                    </div>
                    <span className="text-sm text-fg-muted shrink-0">
                      {formatMoney(j.total)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Activity timeline */}
        <Card>
          <CardHeader>
            <CardTitle>Histórico</CardTitle>
          </CardHeader>
          <CardContent>
            {timeline.length === 0 ? (
              <p className="text-sm text-fg-muted py-6 text-center">Nenhuma atividade registrada.</p>
            ) : (
              <div className="relative pl-4 border-l-2 border-surface-400 space-y-4">
                {timeline.map((a) => (
                  <div key={a.id} className="relative">
                    <div className="absolute -left-[25px] top-1 w-3 h-3 rounded-full bg-surface-500 border-2 border-surface-300" />
                    <p className="text-sm text-fg">{a.summary}</p>
                    <p className="text-xs text-fg-dim mt-0.5">
                      {new Date(a.createdAt).toLocaleString("pt-BR")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
        <CustomerServicePlans customerId={customerId} />
        <CustomerEquipment customerId={customerId} />
      </div>

      <div className="mt-6">
        <CustomerPortalLinks customerId={customerId} />
      </div>
    </div>
  );
}
