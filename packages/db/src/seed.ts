// Demo seed for the integrated operations + appliance diagnostic product.
// Idempotent for the current demo organization name.
import {
  appointments,
  correctionReports,
  customers,
  db,
  diagnosticSessions,
  diagnosticSteps,
  diagnosticWorkflows,
  equipment,
  invoices,
  jobEquipmentLinks,
  jobs,
  notifications,
  orgs,
  plugins,
  traceRoutes,
  users,
} from "./index.js";
import { inArray } from "drizzle-orm";
import { randomBytes, scryptSync } from "node:crypto";

const NOTIFY_EVENTS = ["job.created", "invoice.created", "invoice.paid", "payment.received"];
const FIRST_PARTY_PLUGINS = [
  { slug: "slack-notifier", name: "Slack", description: "Envie alertas de serviços, faturas e pagamentos para um canal do Slack.", events: NOTIFY_EVENTS, scopes: [], transform: "slack" },
  { slug: "discord-notifier", name: "Discord", description: "Envie alertas de serviços, faturas e pagamentos para um canal do Discord.", events: NOTIFY_EVENTS, scopes: [], transform: "discord" },
  { slug: "ntfy-notifier", name: "ntfy", description: "Receba alertas de serviços, faturas e pagamentos no celular pelo ntfy.", events: NOTIFY_EVENTS, scopes: [], transform: "ntfy" },
  { slug: "google-maps", name: "Google Maps e rotas", description: "Localize endereços de atendimento e otimize as rotas dos técnicos.", events: [], scopes: ["jobs:read", "customers:read"], transform: "generic" },
  { slug: "twilio-sms", name: "Twilio SMS", description: "Envie SMS aos clientes sobre serviços e pagamentos.", events: ["job.created", "invoice.created", "payment.received"], scopes: ["jobs:read", "customers:read"], transform: "generic" },
  { slug: "resend-email", name: "Resend Email", description: "Envie e-mails de faturas e orçamentos.", events: ["invoice.created", "estimate.accepted"], scopes: ["invoices:read", "customers:read"], transform: "generic" },
  { slug: "mailchimp", name: "Mailchimp", description: "Sincronize clientes com uma lista de marketing.", events: ["customer.created"], scopes: ["customers:read"], transform: "generic" },
  { slug: "quickbooks", name: "QuickBooks Online", description: "Envie faturas pagas e pagamentos para a contabilidade.", events: ["invoice.paid", "payment.received"], scopes: ["invoices:read"], transform: "generic" },
  { slug: "zapier", name: "Zapier", description: "Envie eventos de serviços a fluxos de automação.", events: ["job.created", "job.updated", "invoice.created", "invoice.paid", "payment.received", "customer.created", "estimate.accepted"], scopes: ["*"], transform: "generic" },
] as const;

async function seedPlugins(): Promise<void> {
  await db
    .insert(plugins)
    .values(
      FIRST_PARTY_PLUGINS.map((plugin) => ({
        ...plugin,
        events: [...plugin.events],
        scopes: [...plugin.scopes],
        firstParty: true,
      })),
    )
    .onConflictDoNothing({ target: plugins.slug });
  console.log(`seed: ${FIRST_PARTY_PLUGINS.length} first-party plugin manifests ensured`);
}

function seedHash(password: string): string {
  const salt = randomBytes(16);
  return `${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;
}

async function main() {
  await seedPlugins();

  const existing = await db
    .select()
    .from(orgs)
    .where(inArray(orgs.name, ["Demo Appliance Service", "ServProx — Empresa demonstrativa"]));
  if (existing.length) {
    console.log("seed: empresa demonstrativa já existe, ignorando dados de exemplo");
    process.exit(0);
  }

  await db.transaction(async (tx) => {
    const [org] = await tx
      .insert(orgs)
      .values({ name: "ServProx — Empresa demonstrativa", timezone: "America/Fortaleza" })
      .returning();

    const [owner] = await tx
      .insert(users)
      .values({
        orgId: org.id,
        email: "owner@demo.test",
        name: "Dana — Responsável",
        role: "owner",
        passwordHash: seedHash("demo12345"),
      })
      .returning();

    const [alice, bob] = await tx
      .insert(customers)
      .values([
        { orgId: org.id, name: "Alice Silva", email: "alice@example.com", phone: "(11) 99999-0101" },
        { orgId: org.id, name: "Bruno Santos", phone: "(11) 99999-0102" },
      ])
      .returning();

    const [refrigerator, dryer] = await tx
      .insert(equipment)
      .values([
        {
          orgId: org.id,
          customerId: alice.id,
          type: "refrigerator",
          make: "KitchenAid",
          model: "KRFF507HPS03",
          serialNumber: "KAD-DEMO-507",
          installDate: new Date("2023-11-15"),
          notes: "Equipamento demonstrativo para procedimento de diagnóstico",
        },
        {
          orgId: org.id,
          customerId: bob.id,
          type: "electric_dryer",
          make: "Whirlpool",
          model: "WED5050LW0",
          serialNumber: "WHR-DEMO-505",
          installDate: new Date("2024-06-01"),
        },
      ])
      .returning();

    const appointmentStart = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const appointmentEnd = new Date(appointmentStart.getTime() + 90 * 60 * 1000);

    const [diagnosticJob, completedJob] = await tx
      .insert(jobs)
      .values([
        {
          orgId: org.id,
          customerId: alice.id,
          assignedTo: owner.id,
          title: "Geladeira não resfria o compartimento de alimentos",
          description: "Cliente relata que o compartimento de alimentos está quente enquanto o congelador permanece frio.",
          status: "scheduled",
          scheduledAt: appointmentStart,
          total: 0,
        },
        {
          orgId: org.id,
          customerId: bob.id,
          assignedTo: owner.id,
          title: "Secadora sem aquecimento — reparo concluído",
          status: "completed",
          scheduledAt: new Date(Date.now() - 86_400_000),
          total: 28900,
        },
      ])
      .returning();

    await tx.insert(appointments).values({
      orgId: org.id,
      jobId: diagnosticJob.id,
      technicianId: owner.id,
      startsAt: appointmentStart,
      endsAt: appointmentEnd,
    });

    await tx.insert(invoices).values({
      orgId: org.id,
      jobId: completedJob.id,
      number: "INV-1001",
      status: "sent",
      total: 28900,
    });

    const [workflow] = await tx
      .insert(diagnosticWorkflows)
      .values({
        orgId: org.id,
        name: "Compartimento quente / verificação do fluxo de ar do evaporador",
        productType: "refrigerator",
        make: "KitchenAid",
        modelFamily: "KRFF507HPS",
        versionNumber: 1,
        supportStatus: "validated",
        lifecycleStatus: "published",
        sourceRevision: "DEMO-TECH-REV-A",
        applicability: {
          models: ["KRFF507HPS03"],
          notes: ["Procedimento demonstrativo; substitua as referências por evidências técnicas autorizadas."],
        },
        limitations: ["Os valores de demonstração são ilustrativos e não devem ser usados em atendimentos reais."],
        publishedAt: new Date(),
      })
      .returning();

    const [confirmCommand, verifySupply, verifyMotor] = await tx
      .insert(diagnosticSteps)
      .values([
        {
          orgId: org.id,
          workflowId: workflow.id,
          stepKey: "confirm-cooling-command",
          publicLabel: "Confirmar comando ativo de refrigeração e falha registrada",
          sequence: 0,
          mode: "guided",
          stepType: "decision",
          purpose: "Confirmar que o ventilador do evaporador recebe comando antes dos testes elétricos.",
          operatingCondition: "Unidade em operação de refrigeração",
          expectedText: "Demanda de refrigeração ativa; documentar códigos de erro armazenados",
          passInterpretation: "Continuar para a verificação da alimentação do ventilador.",
          failInterpretation: "Resolver condições de comando, controle ou sensor antes de condenar o circuito do ventilador.",
          branchRules: { passStepKey: "verify-fan-supply", failStepKey: "stop-no-command" },
          sourceRefs: [{ document: "DEMO-TECH", revision: "A", page: 1 }],
          validationStatus: "validated",
        },
        {
          orgId: org.id,
          workflowId: workflow.id,
          stepKey: "verify-fan-supply",
          publicLabel: "Verificar alimentação do ventilador do evaporador sob comando de refrigeração",
          sequence: 1,
          mode: "both",
          stepType: "check",
          purpose: "Determinar se o controle e o chicote fornecem a alimentação esperada do ventilador.",
          safetyState: "Verificação sob tensão por técnico qualificado",
          powerState: "Energizado",
          operatingCondition: "Refrigeração ativa e ventilador do evaporador comandado",
          meterMode: "VAC",
          point1Label: "Saída do ventilador no controle principal",
          point1Endpoint: "P8-3",
          point2Label: "Referência de neutro",
          point2Endpoint: "P8-1",
          connector: "P8",
          pin: "3 a 1",
          wireColor: "Somente demonstração",
          expectedText: "120 VAC (valor exclusivamente demonstrativo)",
          unit: "VAC",
          passInterpretation: "Caminho da alimentação presente; continuar a verificação do motor e do conector.",
          failInterpretation: "Verificar entrada, saída, condição do conector e chicote antes de recomendar o controle.",
          branchRules: { passStepKey: "verify-fan-motor", failStepKey: "isolate-control-output" },
          sourceRefs: [{ document: "DEMO-TECH", revision: "A", page: 2 }],
          accessibilityNote: "Acessar o conector somente com método isolado apropriado.",
          validationStatus: "validated",
        },
        {
          orgId: org.id,
          workflowId: workflow.id,
          stepKey: "verify-fan-motor",
          publicLabel: "Verificar enrolamento do motor do ventilador do evaporador",
          sequence: 2,
          mode: "both",
          stepType: "check",
          purpose: "Verificar a carga após confirmar disponibilidade da fonte e do retorno.",
          safetyState: "Verificação de resistência sem tensão",
          powerState: "Alimentação desligada e conector isolado",
          operatingCondition: "Unidade desconectada da tomada; conector do motor desconectado",
          meterMode: "Resistência",
          point1Label: "Terminal 1 do motor do ventilador",
          point1Endpoint: "EVAP-FAN-1",
          point2Label: "Terminal 2 do motor do ventilador",
          point2Endpoint: "EVAP-FAN-2",
          connector: "Ventilador do evaporador",
          pin: "1 a 2",
          wireColor: "Somente demonstração",
          expectedText: "Dentro da faixa documentada do motor",
          unit: "Ω",
          passInterpretation: "Enrolamento não está aberto; inspecionar funcionamento mecânico e desempenho sob carga.",
          failInterpretation: "Enrolamento aberto ou fora da faixa sustenta substituição do motor após inspeção do conector.",
          sourceRefs: [{ document: "DEMO-TECH", revision: "A", page: 3 }],
          validationStatus: "validated",
        },
      ])
      .returning();

    await tx.insert(traceRoutes).values([
      {
        orgId: org.id,
        stepId: verifySupply.id,
        label: "Saída do ventilador do controle até referência de neutro",
        routeKind: "controlled_output",
        endpoint1: "P8-3",
        endpoint2: "P8-1",
        segmentIds: ["DEMO-S001", "DEMO-S002", "DEMO-S003"],
        continuityValid: true,
        disconnectedIslands: 0,
        unintendedBranches: 0,
        visualAuditStatus: "passed",
        validationNotes: "Trajeto exclusivamente demonstrativo.",
      },
      {
        orgId: org.id,
        stepId: verifyMotor.id,
        label: "Entre terminais do enrolamento do ventilador do evaporador",
        routeKind: "across_load",
        endpoint1: "EVAP-FAN-1",
        endpoint2: "EVAP-FAN-2",
        segmentIds: ["DEMO-S010"],
        continuityValid: true,
        disconnectedIslands: 0,
        unintendedBranches: 0,
        visualAuditStatus: "passed",
        validationNotes: "Trajeto exclusivamente demonstrativo.",
      },
    ]);

    await tx.insert(jobEquipmentLinks).values({
      orgId: org.id,
      jobId: diagnosticJob.id,
      equipmentId: refrigerator.id,
      linkedBy: owner.id,
    });

    await tx.insert(diagnosticSessions).values({
      orgId: org.id,
      jobId: diagnosticJob.id,
      equipmentId: refrigerator.id,
      workflowId: workflow.id,
      workflowVersion: workflow.versionNumber,
      status: "workflow_ready",
      customerComplaint: "Compartimento de alimentos quente enquanto o congelador parece frio.",
      technicianObservation: "Sessão de diagnóstico criada; observação física pendente da chegada.",
      errorCodes: [],
      startedBy: owner.id,
    });

    // Keep the correction table exercised without creating an open defect.
    await tx.insert(correctionReports).values({
      orgId: org.id,
      workflowId: workflow.id,
      workflowVersion: workflow.versionNumber,
      stepId: confirmCommand.id,
      reportedBy: owner.id,
      category: "seed_validation",
      severity: "low",
      description: "Procedimento demonstrativo revisado durante a configuração.",
      status: "fixed",
      rootCause: "Verificação de dados de exemplo",
      resolution: "Confirmado que o conteúdo demonstrativo permanece identificado como ilustrativo.",
    });

    await tx.insert(notifications).values({
      orgId: org.id,
      userId: owner.id,
      type: "diagnostic.ready",
      title: `Procedimento de diagnóstico disponível para ${diagnosticJob.title}`,
      body: "Equipamento e procedimento demonstrativo vinculados ao agendamento de hoje.",
      link: "/diagnostics",
    });

    console.log(
      `seed: created appliance-service org ${org.id} with workflow ${workflow.id} and diagnostic session`,
    );
  });

  process.exit(0);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
