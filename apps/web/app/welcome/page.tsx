import Link from "next/link";

const operations = [
  ["CRM e histórico de equipamentos", "Clientes, imóveis, aparelhos, anotações, fotos e histórico completo de serviços."],
  ["Agendamento e despacho", "Agendamentos, atribuição de técnicos, situação do serviço, contexto de rota e visitas de retorno."],
  ["Do orçamento ao pagamento", "Tabela de preços, orçamentos, aprovações, faturas, pagamentos offline e pagamento com cartão opcional."],
  ["Ciclo de vida do cliente", "Documentos, acompanhamento de avaliações, planos de serviço, lembretes e registros voltados ao cliente."],
  ["Controle do negócio", "Relatórios, margens, identidade da organização, integrações, backups e auto-hospedagem."],
];

const diagnosticFlow = [
  "Vincule a ordem de serviço ao aparelho exato",
  "Confirme modelo, série e aplicabilidade do procedimento",
  "Comece pela reclamação, código de erro, componente ou circuito",
  "Execute verificações exatas com pontos de medição e condições de operação",
  "Registre a leitura real antes da ramificação do procedimento",
  "Mantenha visíveis o caminho de fiação de suporte e a revisão da fonte",
  "Termine com um registro defensável de reparo, sem conserto ou escalonamento",
];

export default function WelcomePage() {
  return (
    <main className="min-h-screen bg-surface-100 text-fg">
      <header className="sticky top-0 z-50 border-b border-border bg-surface-100/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 w-[min(1180px,calc(100%-32px))] items-center gap-5">
          <Link href="/welcome" className="flex items-center gap-3 text-fg no-underline">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent text-xs font-black text-white">SP</span>
            <div>
              <span className="block font-black tracking-tight">Servprox</span>
              <span className="block text-[10px] text-fg-dim">Operações de serviços de campo</span>
            </div>
          </Link>
          <nav className="ml-auto hidden items-center gap-6 text-sm font-semibold text-fg-muted md:flex">
            <a href="#operations">Operações</a>
            <a href="#diagnostics">Diagnóstico</a>
            <a href="#trust">Modelo de confiança</a>
            <a href="#deploy">Auto-hospedagem</a>
          </nav>
          <Link href="/login" className="rounded-full bg-accent px-4 py-2 text-sm font-black text-white no-underline hover:bg-accent-hover">
            Abrir o app
          </Link>
        </div>
      </header>

      <section className="overflow-hidden border-b border-border bg-gradient-to-br from-surface-100 via-surface-50 to-surface-100">
        <div className="mx-auto grid w-[min(1180px,calc(100%-32px))] gap-12 py-20 lg:grid-cols-[.95fr_1.05fr] lg:items-center lg:py-28">
          <div>
            <p className="mb-5 inline-flex rounded-full border border-accent/30 bg-accent/10 px-3 py-1 text-xs font-black uppercase tracking-[0.18em] text-accent">
              Núcleo operacional + execução de diagnóstico
            </p>
            <h1 className="max-w-4xl text-6xl font-black leading-[.88] tracking-[-0.075em] text-fg md:text-8xl">
              Gerencie o negócio. Execute o diagnóstico.
            </h1>
            <p className="mt-7 max-w-2xl text-lg leading-8 text-fg-muted md:text-xl">
              O Servprox é uma plataforma de serviços de campo auto-hospedável com todo o fluxo operacional que as empresas de serviços esperam — além da execução de diagnósticos específicos por aparelho, que conecta a reclamação, os pontos exatos de teste, as leituras medidas e as evidências de fiação.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/login" className="rounded-full bg-accent px-5 py-3 text-sm font-black text-white no-underline hover:bg-accent-hover">
                Abrir o produto
              </Link>
              <a href="https://github.com/niko4244/openfieldpro" target="_blank" rel="noopener noreferrer" className="rounded-full border border-border bg-surface-50 px-5 py-3 text-sm font-bold text-fg no-underline hover:bg-surface-200">
                Ver repositório
              </a>
            </div>
            <div className="mt-10 grid max-w-2xl grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {[
                "Código aberto",
                "Auto-hospedável",
                "Sem telemetria obrigatória",
                "Núcleo de diagnóstico de aparelhos",
              ].map((item) => (
                <div key={item} className="rounded-2xl border border-border bg-surface-50 p-3 text-center font-semibold text-fg-muted">
                  {item}
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-[2rem] border border-border bg-surface-50 p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-border pb-4">
              <div>
                <p className="text-xs font-black uppercase tracking-[.18em] text-accent">Comando de campo de hoje</p>
                <p className="mt-1 text-xl font-black text-fg">Próxima visita e estado do diagnóstico</p>
              </div>
              <span className="rounded-full bg-green/10 px-3 py-1 text-xs font-bold text-green">Sincronizado</span>
            </div>
            <div className="mt-5 grid gap-4">
              <div className="rounded-2xl border border-border bg-surface-200 p-5">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wide text-fg-dim">9:30 · Refrigerador</p>
                    <p className="mt-2 text-lg font-black text-fg">Sem refrigeração no compartimento de alimentos frescos</p>
                    <p className="mt-1 text-sm text-fg-muted">Modelo e série confirmados · procedimento validado baixado</p>
                  </div>
                  <span className="rounded-full bg-blue/10 px-3 py-1 text-xs font-bold text-blue">Em teste</span>
                </div>
                <div className="mt-5 rounded-xl border border-accent/30 bg-accent/5 p-4">
                  <p className="text-xs font-black uppercase tracking-wide text-accent">Verificação ativa</p>
                  <p className="mt-2 font-bold text-fg">Verificar a alimentação do ventilador do evaporador sob comando de refrigeração</p>
                  <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                    <div className="rounded-lg bg-surface-100 p-3"><span className="text-fg-dim">Ponto 1</span><p className="mt-1 font-semibold text-fg">Control P8-3</p></div>
                    <div className="rounded-lg bg-surface-100 p-3"><span className="text-fg-dim">Ponto 2</span><p className="mt-1 font-semibold text-fg">Referência de neutro</p></div>
                    <div className="rounded-lg bg-surface-100 p-3"><span className="text-fg-dim">Condição</span><p className="mt-1 font-semibold text-fg">Refrigeração ativa</p></div>
                    <div className="rounded-lg bg-surface-100 p-3"><span className="text-fg-dim">Esperado</span><p className="mt-1 font-semibold text-fg">120 VAC</p></div>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {[["4", "visitas hoje"], ["2", "diagnósticos ativos"], ["R$ 1,8 mil", "orçamentos abertos"]].map(([value, label]) => (
                  <div key={label} className="rounded-2xl border border-border bg-surface-200 p-4 text-center">
                    <p className="text-2xl font-black text-fg">{value}</p>
                    <p className="mt-1 text-xs text-fg-muted">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="operations" className="border-b border-border py-20">
        <div className="mx-auto w-[min(1180px,calc(100%-32px))]">
          <div className="max-w-3xl">
            <p className="text-xs font-black uppercase tracking-[.2em] text-blue">Núcleo operacional completo</p>
            <h2 className="mt-3 text-4xl font-black tracking-tight text-fg md:text-6xl">O sistema de gestão não é um detalhe.</h2>
            <p className="mt-5 text-lg leading-8 text-fg-muted">
              O Servprox mantém todo o ciclo de vida de ordens de serviço e clientes esperado de uma plataforma moderna de serviços de campo. A execução de diagnósticos é integrada a esse ciclo de vida, em vez de substituí-lo.
            </p>
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {operations.map(([title, description]) => (
              <article key={title} className="rounded-3xl border border-border bg-surface-50 p-6">
                <p className="text-lg font-black text-fg">{title}</p>
                <p className="mt-3 text-sm leading-6 text-fg-muted">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section id="diagnostics" className="border-b border-border bg-surface-50 py-20">
        <div className="mx-auto grid w-[min(1180px,calc(100%-32px))] gap-12 lg:grid-cols-[.8fr_1.2fr]">
          <div>
            <p className="text-xs font-black uppercase tracking-[.2em] text-accent">Diferencial específico por aparelho</p>
            <h2 className="mt-3 text-4xl font-black tracking-tight text-fg md:text-6xl">A informação técnica vira um fluxo executável.</h2>
            <p className="mt-5 text-lg leading-8 text-fg-muted">
              Manuais estáticos, tabelas de códigos de erro e diagramas de fiação continuam sendo a evidência. O Servprox os conecta em uma sequência pronta para o campo, sem esconder os pontos de medição, as condições de operação, os valores medidos ou a validação de rota.
            </p>
          </div>
          <div className="grid gap-3">
            {diagnosticFlow.map((step, index) => (
              <div key={step} className="flex items-center gap-4 rounded-2xl border border-border bg-surface-100 p-4">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent/15 font-black text-accent">{index + 1}</span>
                <p className="font-semibold text-fg">{step}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="trust" className="border-b border-border py-20">
        <div className="mx-auto grid w-[min(1180px,calc(100%-32px))] gap-6 lg:grid-cols-3">
          {[
            ["Situação de suporte explícita", "As situações validado, piloto, experimental, sem suporte, suspenso e aposentado permanecem visíveis. Um procedimento ausente nunca é disfarçado de resposta."],
            ["Critérios de publicação", "As verificações executáveis exigem pontos exatos, condições de operação, resultados esperados, continuidade validada e auditoria visual de traço aprovada."],
            ["Ciclo de correção em campo", "Os técnicos podem relatar defeitos de ponto, rota, leitura, ramificação, usabilidade ou segurança. Relatos críticos de segurança suspendem o procedimento até a revisão."],
          ].map(([title, copy]) => (
            <article key={title} className="rounded-3xl border border-border bg-surface-50 p-6">
              <p className="text-xl font-black text-fg">{title}</p>
              <p className="mt-3 text-sm leading-6 text-fg-muted">{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="deploy" className="py-20">
        <div className="mx-auto flex w-[min(1180px,calc(100%-32px))] flex-col items-start justify-between gap-8 rounded-[2rem] border border-accent/25 bg-accent/5 p-8 lg:flex-row lg:items-center lg:p-12">
          <div className="max-w-3xl">
            <p className="text-xs font-black uppercase tracking-[.2em] text-accent">Seja dono da implantação</p>
            <h2 className="mt-3 text-4xl font-black tracking-tight text-fg">Rode você mesmo. Mantenha o controle dos dados.</h2>
            <p className="mt-4 text-lg leading-8 text-fg-muted">
              PostgreSQL, Fastify, Next.js, Expo, Redis, armazenamento de objetos e implantação em contêineres continuam fazendo parte da base aberta do produto.
            </p>
          </div>
          <a href="https://github.com/niko4244/openfieldpro" target="_blank" rel="noopener noreferrer" className="shrink-0 rounded-full bg-accent px-6 py-3 text-sm font-black text-white no-underline hover:bg-accent-hover">
            Revisar o código
          </a>
        </div>
      </section>

      <footer className="border-t border-border py-8">
        <div className="mx-auto flex w-[min(1180px,calc(100%-32px))] flex-wrap items-center justify-between gap-3 text-sm text-fg-dim">
          <span>Servprox</span>
          <span>Operações de serviços de campo com evidências de diagnóstico visíveis.</span>
        </div>
      </footer>
    </main>
  );
}
