import { Badge } from "@/components/ui/badge";
import type { JobStatus, InvoiceStatus } from "@ofp/shared";

const jobStatusMap: Record<JobStatus, "lead" | "scheduled" | "in_progress" | "completed" | "canceled"> = {
  lead: "lead",
  scheduled: "scheduled",
  in_progress: "in_progress",
  completed: "completed",
  canceled: "canceled",
};

const invoiceStatusMap: Record<InvoiceStatus, "draft" | "sent" | "paid" | "void"> = {
  draft: "draft",
  sent: "sent",
  paid: "paid",
  void: "void",
};

const jobLabels: Record<JobStatus,string> = {lead:"Novo pedido",scheduled:"Agendado",in_progress:"Em andamento",completed:"Concluído",canceled:"Cancelado"};
const invoiceLabels: Record<InvoiceStatus,string> = {draft:"Rascunho",sent:"Enviado",paid:"Pago",void:"Anulado"};

export function JobStatusBadge({ status }: { status: JobStatus }) {
  return <Badge variant={jobStatusMap[status]}>{jobLabels[status] ?? status}</Badge>;
}

export function InvoiceStatusBadge({ status }: { status: InvoiceStatus }) {
  return <Badge variant={invoiceStatusMap[status]}>{invoiceLabels[status] ?? status}</Badge>;
}
