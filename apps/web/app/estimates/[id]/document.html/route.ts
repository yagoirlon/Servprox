import { serverApi, ServerApiError } from "@/lib/server-api";
import { estimateDocumentHtml } from "@/lib/document-data";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  let data;
  try {
    data = await Promise.all([
      serverApi.estimate(id), serverApi.jobs(), serverApi.customers(), serverApi.org(),
    ]);
  } catch (error) {
    const status = error instanceof ServerApiError && [401, 403, 404].includes(error.status) ? error.status : 503;
    return Response.json({ error: "Não foi possível acessar o documento." }, { status, headers: { "cache-control": "private, no-store" } });
  }
  const [estimate, jobs, customers, org] = data;

  const job = jobs.find((row) => row.id === estimate.jobId) ?? null;
  const customer = job ? customers.find((row) => row.id === job.customerId) ?? null : null;
  const html = estimateDocumentHtml({ estimate, customer, job, lineItems: estimate.lineItems, org });
  const estimateNumber = estimate.number;

  return new Response(html, {
    headers: {
      "content-type": "text/html; charset=utf-8",
      "cache-control": "private, no-store",
      "content-disposition": `inline; filename="${estimateNumber}.html"`,
    },
  });
}
