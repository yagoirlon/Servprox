const LABELS: Record<string, string> = {
  validated: "Validado", published: "Publicado", suspended: "Suspenso",
  pilot: "Piloto", experimental: "Experimental", unsupported: "Sem cobertura",
  draft: "Rascunho", workflow_ready: "Procedimento disponível", needs_coverage: "Exige cobertura",
  field: "Campo", guided: "Guiado", both: "Ambos", check: "Verificação", decision: "Decisão",
  pass: "Aprovado", fail: "Reprovado", within_range: "Dentro da faixa", out_of_range: "Fora da faixa",
  unable: "Sem acesso", not_reproduced: "Condição não reproduzida",
  passed: "Aprovado", failed: "Reprovado", pending: "Pendente", review_required: "Exige revisão",
  diagnosed: "Diagnosticado", inconclusive: "Inconclusivo", escalated: "Encaminhado", completed: "Concluído",
  scheduled: "Agendado", lead: "Novo pedido", in_progress: "Em andamento", canceled: "Cancelado",
  refrigerator: "Geladeira", dryer: "Secadora", blocked: "Bloqueado", unresolved: "Não resolvido",
};
export function diagnosticLabel(value: string) {
  return LABELS[value] ?? value.replaceAll("_", " ");
}
