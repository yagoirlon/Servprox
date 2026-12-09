import Link from "next/link";
import { serverApi } from "@/lib/server-api";
import { estimateDocumentHtml } from "@/lib/document-data";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { DocumentPreviewWorkbench } from "@/components/document-preview-workbench";

export default async function EstimatePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [estimate, jobs, customers, org] = await Promise.all([
    serverApi.estimate(id).catch(() => null),
    serverApi.jobs().catch(() => []),
    serverApi.customers().catch(() => []),
    serverApi.org().catch(() => null),
  ]);

  if (!estimate) {
    return (
      <div>
        <PageHeader title="Prévia de orçamento indisponível" description={`Identificador: ${id}`} />
        <Card>
          <EmptyState title="Nenhum dado de orçamento" description="Confira o identificador ou a conexão e entre novamente na sua conta." />
        </Card>
      </div>
    );
  }

  const job = jobs.find((row) => row.id === estimate.jobId) ?? null;
  const customer = job ? customers.find((row) => row.id === job.customerId) ?? null : null;
  const html = estimateDocumentHtml({ estimate, customer, job, lineItems: estimate.lineItems, org });
  const estimateNumber = estimate.number;
  const variants = estimate.status === "approved" ? undefined : estimate.options.map((option) => ({
    id: option.id,
    label: option.label,
    html: estimateDocumentHtml({
      estimate: { ...estimate, selectedOptionId: option.id },
      customer,
      job,
      lineItems: estimate.lineItems,
      org,
    }),
  }));

  return (
    <div>
      <PageHeader
        title={`Prévia ${estimateNumber}`}
        description="Prévia de orçamento para o cliente."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/estimates/${estimate.id}/document.html`} target="_blank">
              <Button size="sm" variant="secondary">Abrir visão do cliente</Button>
            </Link>
            {job && (
              <Link href={`/jobs/${job.id}`}>
                <Button size="sm" variant="secondary">Voltar ao serviço</Button>
              </Link>
            )}
          </div>
        }
      />
      <DocumentPreviewWorkbench
        documents={[{ id: "estimate", label: "Orçamento", html, variants }]}
        fileName={`${estimateNumber}.html`}
      />
    </div>
  );
}
