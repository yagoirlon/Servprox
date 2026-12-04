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
    customerName: "Cliente Demo",
    customerEmail: "customer@example.com",
    customerPhone: "(555) 010-1234",
    jobTitle: "Revisão sazonal de climatização",
    notes: "Obrigado por escolher esta empresa de serviços. Este é um modelo de pré-visualização e ainda não é o renderizador final de PDF.",
    lineItems: [
      { description: "Diagnóstico e revisão", quantity: 1, unitPriceCents: 12900 },
      { description: "Troca de filtro", quantity: 2, unitPriceCents: 2400 },
      { description: "Desconto do plano de serviço", quantity: 1, unitPriceCents: -1500 },
    ],
    paymentsCents: 0,
    branding: {
      companyName: "Servprox Demo",
      brandColor: "#22C55E",
      footerText: "Pré-visualização de documento do centro de comando de serviços de campo",
      removeOpenFieldProAttribution: false,
    },
  });

  return (
    <div>
      <PageHeader
        title="Pré-visualização de documentos"
        description="Base de renderização de documentos personalizáveis: fatura, orçamento, recibo, ordem de serviço e plano de serviço."
      />
      <Card className="mb-5 border-accent/30 bg-accent/5">
        <p className="text-sm text-fg-muted">
          Esta é a base de renderização em HTML. O próximo passo é conectar dados reais de faturas e orçamentos a este renderizador e exportar para PDF e e-mail.
        </p>
      </Card>
      <iframe
        title="Pré-visualização de documento Servprox"
        srcDoc={html}
        className="h-[900px] w-full rounded-2xl border border-border bg-white"
      />
    </div>
  );
}
