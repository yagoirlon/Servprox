import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const documentTypes = [
  {
    title: "Faturas",
    description: "Faturas e recibos voltados ao cliente, gerados a partir de itens e pagamentos reais.",
    href: "/invoices",
  },
  {
    title: "Orçamentos",
    description: "Pré-visualizações de orçamentos voltadas ao cliente, geradas a partir dos totais e itens do serviço.",
    href: "/estimates",
  },
  {
    title: "Pré-visualização de modelo",
    description: "Demonstração isolada do renderizador de documentos compartilhado Field Command.",
    href: "/documents/preview",
  },
];

export default function DocumentsPage() {
  return (
    <div>
      <PageHeader
        title="Documentos"
        description="Base de documentos personalizáveis com a marca: fatura, orçamento, recibo, ordem de serviço e plano de serviço."
      />

      <Card className="mb-6 border-accent/30 bg-accent/5">
        <p className="text-sm text-fg-muted">
          A implementação atual gera documentos HTML que podem ser impressos ou salvos como PDF. A próxima camada de produção é a geração de PDF no servidor e o envio por e-mail usando o mesmo renderizador compartilhado.
        </p>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {documentTypes.map((item) => (
          <Card key={item.title} className="flex flex-col justify-between gap-5">
            <div>
              <h2 className="text-lg font-semibold text-fg">{item.title}</h2>
              <p className="mt-2 text-sm text-fg-muted">{item.description}</p>
            </div>
            <Link href={item.href}>
              <Button size="sm" variant="secondary">Abrir</Button>
            </Link>
          </Card>
        ))}
      </div>

      <Card className="mt-6">
        <h2 className="text-base font-semibold text-fg">Rotas diretas de exportação HTML</h2>
        <div className="mt-3 grid gap-2 text-sm text-fg-muted">
          <code>/invoices/[invoiceId]/document.html</code>
          <code>/estimates/[estimateId]/document.html</code>
        </div>
      </Card>
    </div>
  );
}
