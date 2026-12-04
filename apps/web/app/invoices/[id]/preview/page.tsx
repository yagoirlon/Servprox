import Link from "next/link";
import { api } from "@/lib/api";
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
    api.invoice(id).catch(() => null),
    api.jobs().catch(() => []),
    api.customers().catch(() => []),
    api.org().catch(() => null),
  ]);

  if (!invoice) {
    return (
      <div>
        <PageHeader title="Pré-visualização da fatura indisponível" description={`ID da fatura: ${id}`} />
        <Card>
          <EmptyState title="Sem dados da fatura" description="Verifique o ID da fatura ou a conexão com a API." />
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
        title={`Pré-visualização ${invoice.number}`}
        description="Pré-visualização do documento da fatura/recibo voltado ao cliente."
        actions={
          <div className="flex flex-wrap gap-2">
            <Link href={`/invoices/${invoice.id}/document.html`} target="_blank">
              <Button size="sm" variant="secondary">Abrir visualização do cliente</Button>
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
