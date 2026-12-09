import { serverApi, ServerApiError } from "@/lib/server-api";
import { invoiceDocumentHtml } from "@/lib/document-data";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  let data;
  try {
    data = await Promise.all([
      serverApi.invoice(id), serverApi.jobs(), serverApi.customers(), serverApi.org(),
    ]);
  } catch (error) {
    const status = error instanceof ServerApiError && [401, 403, 404].includes(error.status) ? error.status : 503;
    return Response.json({ error: "Não foi possível acessar o documento." }, { status, headers: { "cache-control": "private, no-store" } });
  }
  const [invoice, jobs, customers, org] = data;

  const job = jobs.find((row) => row.id === invoice.jobId) ?? null;
  const customer = job ? customers.find((row) => row.id === job.customerId) ?? null : null;
  const html = invoiceDocumentHtml({ invoice, customer, job, lineItems: invoice.lineItems, org });

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "content-disposition": `inline; filename="${invoice.number}.html"`,
    },
  });
}
