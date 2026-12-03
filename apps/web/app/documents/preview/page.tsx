import { renderFieldDocumentHtml } from "@ofp/shared";
import { PageHeader } from "@/components/page-header";
import { Card } from "@/components/ui/card";

export default function DocumentPreviewPage() {
  const html = renderFieldDocumentHtml({
    kind: "invoice",
    number: "INV-DEMO-1001",
    status: "draft",
    issuedAt: new Date().toLocaleDateString(),
    dueAt: new Date(Date.now() + 14 * 86400000).toLocaleDateString(),
    customerName: "Cliente exemplo",
    customerEmail: "customer@example.com",
    customerPhone: "(555) 010-1234",
    jobTitle: "Manutenção de ar-condicionado",
    notes: "Thank you for choosing this service business. This is a preview template and not a final PDF renderer yet.",
    lineItems: [
      { description: "Diagnóstico e manutenção", quantity: 1, unitPriceCents: 12900 },
      { description: "Troca de filtro", quantity: 2, unitPriceCents: 2400 },
      { description: "Desconto do plano de serviço", quantity: 1, unitPriceCents: -1500 },
    ],
    paymentsCents: 0,
    branding: {
      companyName: "Servprox — Empresa exemplo",
      brandColor: "#22C55E",
      footerText: "Field service command center document preview",
      removeOpenFieldProAttribution: false,
    },
  });

  return (
    <div>
      <PageHeader
        title="Prévia do documento"
        description="Modelos personalizáveis de documentos de serviço."
      />
      <Card className="mb-5 border-accent/30 bg-accent/5">
        <p className="text-sm text-fg-muted">
          Exemplo de documento para conferência visual. Os dados abaixo são fictícios.
        </p>
      </Card>
      <iframe
        title="OpenFieldPro document preview"
        srcDoc={html}
        className="h-[900px] w-full rounded-2xl border border-border bg-white"
      />
    </div>
  );
}
