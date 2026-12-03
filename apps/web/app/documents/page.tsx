import Link from "next/link";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const documentTypes = [
  {
    title: "Faturas",
    description: "Faturas e recibos gerados a partir dos itens e pagamentos registrados.",
    href: "/invoices",
  },
  {
    title: "Orçamentos",
    description: "Prévia dos orçamentos com valores e itens do serviço.",
    href: "/estimates",
  },
  {
    title: "Prévia do modelo",
    description: "Demonstração do modelo de documentos.",
    href: "/documents/preview",
  },
];

export default function DocumentsPage() {
  return (
    <div>
      <PageHeader
        title="Documentos"
        description="Modelos personalizáveis de faturas, orçamentos, recibos, ordens de serviço e planos."
      />

      <Card className="mb-6 border-accent/30 bg-accent/5">
        <p className="text-sm text-fg-muted">
          Visualize documentos e utilize a impressão do navegador para salvar em PDF.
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
        <h2 className="text-base font-semibold text-fg">Rotas de exportação HTML</h2>
        <div className="mt-3 grid gap-2 text-sm text-fg-muted">
          <code>/invoices/[invoiceId]/document.html</code>
          <code>/estimates/[estimateId]/document.html</code>
        </div>
      </Card>
    </div>
  );
}
