import Link from "next/link";
import { serverApi } from "@/lib/server-api";
import { invoiceDocumentHtml } from "@/lib/document-data";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/empty-state";
import { DocumentPreviewWorkbench } from "@/components/document-preview-workbench";

export default async function InvoicePreviewPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const [invoice, jobs, customers, org] = await Promise.all([
    serverApi.invoice(id).catch(() => null),
    serverApi.jobs().catch(() => []),
    serverApi.customers().catch(() => []),
    serverApi.org().catch(() => null),
  ]);

  if (!invoice) {
    return (
      <div>
        <PageHeader title="Prévia de fatura indisponível" description={`Identificador: ${id}`} />
        <Card>
          <EmptyState title="Nenhum dado de fatura" description="Confira o identificador ou a conexão e entre novamente na sua conta." />
        </Card>
      </div>
    );
  }

  const job = jobs.find((row) => row.id === invoice.jobId) ?? null;
  const customer = job ? customers.find((row) => row.id === job.customerId) ?? null : null;
  const html = invoiceDocumentHtml({ invoice, customer, job, lineItems: invoice.lineItems, org });

  return (
    <div>
      <PageHeader
        title={`Prévia ${invoice.number}`}
        description="Prévia de fatura para o cliente."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/invoices/${invoice.id}/document.html`} target="_blank">
              <Button size="sm" variant="secondary">Abrir visão do cliente</Button>
            </Link>
            <Link href={`/invoices/${invoice.id}`}>
              <Button size="sm" variant="secondary">Voltar à fatura</Button>
            </Link>
          </div>
        }
      />
      <DocumentPreviewWorkbench
        documents={[{ id: "invoice", label: "Fatura", html }]}
        fileName={`${invoice.number}.html`}
      />
    </div>
  );
}
