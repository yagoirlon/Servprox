export type DocumentFormat = "email" | "envelope";
export type InvoiceDueTerm = "on_receipt" | "work_start" | "work_completion" | "net_days";
export type EstimateApprovalMode = "single_option" | "multiple_options";
export type DepositMode = "none" | "fixed" | "percent";

export interface BusinessHoursSettings {
  timezone: string;
  workDays: string[];
  startTime: string;
  endTime: string;
}

export interface InvoiceVisibilitySettings {
  showBusinessInfo: boolean;
  showCustomerInfo: boolean;
  showJobInfo: boolean;
  showLineItems: boolean;
  showLineItemPrices: boolean;
  showPayments: boolean;
  showBalance: boolean;
}

export interface InvoiceSettings {
  dueTerm: InvoiceDueTerm;
  netDays: number;
  format: DocumentFormat;
  defaultMessage: string;
  paymentInstructions: string;
  reminderDays: number[];
  visibility: InvoiceVisibilitySettings;
}

export interface EstimateVisibilitySettings {
  showBusinessInfo: boolean;
  showCustomerInfo: boolean;
  showJobInfo: boolean;
  showLineItems: boolean;
  showLineItemPrices: boolean;
  showOptionSummary: boolean;
}

export interface EstimateSettings {
  expirationDays: number;
  approvalMode: EstimateApprovalMode;
  signatureRequired: boolean;
  depositMode: DepositMode;
  depositValue: number;
  format: DocumentFormat;
  defaultMessage: string;
  optionLabels: [string, string, string];
  visibility: EstimateVisibilitySettings;
}

export interface PaymentSettings {
  onlinePaymentsEnabled: boolean;
  allowManualCash: boolean;
  allowManualCheck: boolean;
  allowManualCard: boolean;
  allowPartialPayments: boolean;
  tipsEnabled: boolean;
}

export interface TaxProfile {
  id: string;
  name: string;
  /** Tax rate in basis points (0–10000, i.e. 0%–100%). */
  rateBps: number;
  isDefault: boolean;
}

export type DiscountType = "fixed" | "percent";

export interface SavedDiscount {
  id: string;
  name: string;
  type: DiscountType;
  /** Fixed discounts: cents. Percent discounts: basis points (0–10000). */
  value: number;
}

/**
 * Immutable pricing breakdown captured when a document total is computed.
 * Stored on invoices, estimates, and estimate options so later settings
 * changes never rewrite issued numbers.
 */
export interface PricingSnapshot {
  /** Sum of line totals before adjustments (cents). */
  subtotal: number;
  /** Discount amount applied (cents). */
  discount: number;
  /** Tax amount applied to the discounted subtotal (cents). */
  tax: number;
  /** subtotal - discount + tax (cents). */
  total: number;
  /** Rate that produced the tax (basis points). */
  taxRateBps: number;
  taxProfileId: string | null;
  taxLabel: string;
  discountId: string | null;
  discountLabel: string;
  discountType: DiscountType | null;
}

export interface TaxSettings {
  taxEnabled: boolean;
  taxLabel: string;
  defaultTaxRateBps: number;
  taxProfiles: TaxProfile[];
  discountsEnabled: boolean;
  defaultDiscountLabel: string;
  discounts: SavedDiscount[];
}

export interface MessageSettings {
  invoiceEmailSubject: string;
  invoiceEmailBody: string;
  estimateEmailSubject: string;
  estimateEmailBody: string;
  reviewRequestBody: string;
  portalLinkSubject: string;
  portalLinkBody: string;
}

export interface NumberingSettings {
  invoicePrefix: string;
  invoiceNextNumber: number;
  estimatePrefix: string;
  estimateNextNumber: number;
}

export interface PortalSettings {
  enabled: boolean;
  showSponsorSlot: boolean;
  allowEstimateApproval: boolean;
  allowInvoicePayment: boolean;
  allowServiceHistory: boolean;
}

export interface BusinessSettings {
  businessHours: BusinessHoursSettings;
  serviceAreas: string[];
  invoice: InvoiceSettings;
  estimate: EstimateSettings;
  payments: PaymentSettings;
  taxes: TaxSettings;
  messages: MessageSettings;
  numbering: NumberingSettings;
  portal: PortalSettings;
}

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  businessHours: {
    timezone: "America/New_York",
    workDays: ["mon", "tue", "wed", "thu", "fri"],
    startTime: "08:00",
    endTime: "17:00",
  },
  serviceAreas: [],
  invoice: {
    dueTerm: "net_days",
    netDays: 14,
    format: "email",
    defaultMessage: "Thank you for your business. Please review the invoice and pay the balance by the due date.",
    paymentInstructions: "Pay online if enabled, or contact the office to arrange cash, check, or card payment.",
    reminderDays: [3, 7, 14],
    visibility: {
      showBusinessInfo: true,
      showCustomerInfo: true,
      showJobInfo: true,
      showLineItems: true,
      showLineItemPrices: true,
      showPayments: true,
      showBalance: true,
    },
  },
  estimate: {
    expirationDays: 30,
    approvalMode: "single_option",
    signatureRequired: true,
    depositMode: "none",
    depositValue: 0,
    format: "email",
    defaultMessage: "This estimate is valid pending final service conditions and customer approval.",
    optionLabels: ["Good", "Better", "Best"],
    visibility: {
      showBusinessInfo: true,
      showCustomerInfo: true,
      showJobInfo: true,
      showLineItems: true,
      showLineItemPrices: true,
      showOptionSummary: true,
    },
  },
  payments: {
    onlinePaymentsEnabled: false,
    allowManualCash: true,
    allowManualCheck: true,
    allowManualCard: true,
    allowPartialPayments: true,
    tipsEnabled: false,
  },
  taxes: {
    taxEnabled: false,
    taxLabel: "Sales tax",
    defaultTaxRateBps: 0,
    taxProfiles: [],
    discountsEnabled: true,
    defaultDiscountLabel: "Discount",
    discounts: [],
  },
  messages: {
    invoiceEmailSubject: "Invoice {{invoiceNumber}} from {{companyName}}",
    invoiceEmailBody: "Hi {{customerName}}, your invoice is ready. Balance due: {{balance}}.",
    estimateEmailSubject: "Estimate from {{companyName}}",
    estimateEmailBody: "Hi {{customerName}}, please review estimate {{estimateNumber}} and approve the option that works best.",
    reviewRequestBody: "Thanks for choosing {{companyName}}. If we earned it, please leave us a review.",
    portalLinkSubject: "Your customer portal link from {{companyName}}",
    portalLinkBody: "Hi {{customerName}},\n\nHere is your secure customer portal link for {{companyName}}:\n\n{{portalLink}}\n\n{{#portalExpiresAt}}This link expires {{portalExpiresAt}}.\n\n{{/portalExpiresAt}}Use it to review your balance, pay online, see receipts, and view your service plan.",
  },
  numbering: {
    invoicePrefix: "INV",
    invoiceNextNumber: 1000,
    estimatePrefix: "EST",
    estimateNextNumber: 1000,
  },
  portal: {
    enabled: true,
    showSponsorSlot: true,
    allowEstimateApproval: true,
    allowInvoicePayment: true,
    allowServiceHistory: true,
  },
};

/** Portuguese defaults for Brazilian installations; stored custom text is preserved. */
export function businessSettingsDefaults(brazilian = process.env.NEXT_PUBLIC_SERVPROX_CURRENCY === "BRL"): BusinessSettings {
  if (!brazilian) return DEFAULT_BUSINESS_SETTINGS;
  return {
    ...DEFAULT_BUSINESS_SETTINGS,
    businessHours: { ...DEFAULT_BUSINESS_SETTINGS.businessHours, timezone: "America/Sao_Paulo" },
    invoice: {
      ...DEFAULT_BUSINESS_SETTINGS.invoice,
      defaultMessage: "Agradecemos a preferência. Confira a fatura e pague o saldo até o vencimento.",
      paymentInstructions: "Entre em contato com o prestador para combinar o pagamento. Registre apenas pagamentos confirmados.",
    },
    estimate: {
      ...DEFAULT_BUSINESS_SETTINGS.estimate,
      defaultMessage: "Este orçamento está sujeito às condições finais do serviço e à aprovação do cliente.",
      optionLabels: ["Básico", "Intermediário", "Completo"],
    },
    taxes: { ...DEFAULT_BUSINESS_SETTINGS.taxes, taxLabel:"Imposto", defaultDiscountLabel:"Desconto" },
    messages: {
      invoiceEmailSubject:"Fatura {{invoiceNumber}} de {{companyName}}",
      invoiceEmailBody:"Olá, {{customerName}}! Sua fatura está disponível. Saldo a pagar: {{balance}}.",
      estimateEmailSubject:"Orçamento de {{companyName}}",
      estimateEmailBody:"Olá, {{customerName}}! Confira o orçamento {{estimateNumber}} e aprove a opção desejada.",
      reviewRequestBody:"Obrigado por escolher {{companyName}}. Conte-nos como foi seu atendimento.",
      portalLinkSubject:"Seu link de acesso ao portal de {{companyName}}",
      portalLinkBody:"Olá, {{customerName}}!\n\nEste é seu link privado para o portal de {{companyName}}:\n\n{{portalLink}}\n\n{{#portalExpiresAt}}O link expira em {{portalExpiresAt}}.\n\n{{/portalExpiresAt}}Consulte seu saldo, recibos e plano de serviço.",
    },
  };
}

export function mergeBusinessSettings(input: unknown): BusinessSettings {
  const defaults=businessSettingsDefaults();
  const value = isRecord(input) ? input : {};
  const invoice = { ...(isRecord(value.invoice) ? value.invoice : {}) };
  const estimate = { ...(isRecord(value.estimate) ? value.estimate : {}) };
  const taxes = { ...(isRecord(value.taxes) ? value.taxes : {}) };
  const messages = { ...(isRecord(value.messages) ? value.messages : {}) };
  // Old installs saved the exact English defaults. Localize only those known
  // defaults in BRL mode; do not translate user-authored terms or messages.
  if (process.env.NEXT_PUBLIC_SERVPROX_CURRENCY === "BRL") {
    function translateDefaults(target: Record<string, unknown>, old: object, localized: object) {
      for (const [key, text] of Object.entries(old)) {
        const replacement = (localized as Record<string, unknown>)[key];
        if (typeof text === "string" && target[key] === text && typeof replacement === "string") target[key] = replacement;
      }
    }
    translateDefaults(invoice, DEFAULT_BUSINESS_SETTINGS.invoice, defaults.invoice);
    translateDefaults(estimate, DEFAULT_BUSINESS_SETTINGS.estimate, defaults.estimate);
    translateDefaults(taxes, DEFAULT_BUSINESS_SETTINGS.taxes, defaults.taxes);
    translateDefaults(messages, DEFAULT_BUSINESS_SETTINGS.messages, defaults.messages);
    if (Array.isArray(estimate.optionLabels) && estimate.optionLabels.length === 3 &&
        estimate.optionLabels.every((label, i) => label === DEFAULT_BUSINESS_SETTINGS.estimate.optionLabels[i])) {
      estimate.optionLabels = [...defaults.estimate.optionLabels];
    }
  }

  return {
    ...defaults,
    ...value,
    businessHours: {
      ...defaults.businessHours,
      ...(isRecord(value.businessHours) ? value.businessHours : {}),
    },
    serviceAreas: Array.isArray(value.serviceAreas) ? value.serviceAreas.filter((item): item is string => typeof item === "string") : [],
    invoice: {
      ...defaults.invoice,
      ...invoice,
      visibility: {
        ...defaults.invoice.visibility,
        ...(isRecord(invoice.visibility) ? invoice.visibility : {}),
      },
    },
    estimate: {
      ...defaults.estimate,
      ...estimate,
      optionLabels: normalizeOptionLabels(estimate.optionLabels, defaults.estimate.optionLabels),
      visibility: {
        ...defaults.estimate.visibility,
        ...(isRecord(estimate.visibility) ? estimate.visibility : {}),
      },
    },
    payments: {
      ...defaults.payments,
      ...(isRecord(value.payments) ? value.payments : {}),
    },
    taxes: {
      ...defaults.taxes,
      ...taxes,
      taxProfiles: normalizeTaxProfiles((isRecord(value.taxes) ? value.taxes : {}).taxProfiles),
      discounts: normalizeDiscounts((isRecord(value.taxes) ? value.taxes : {}).discounts),
    },
    messages: {
      ...defaults.messages,
      ...messages,
    },
    numbering: {
      ...defaults.numbering,
      ...(isRecord(value.numbering) ? value.numbering : {}),
    },
    portal: {
      ...defaults.portal,
      ...(isRecord(value.portal) ? value.portal : {}),
    },
  };
}

function normalizeOptionLabels(value: unknown, fallback:[string,string,string]): [string, string, string] {
  if (!Array.isArray(value)) return [...fallback];
  return [
    typeof value[0] === "string" && value[0].trim() ? value[0] : fallback[0],
    typeof value[1] === "string" && value[1].trim() ? value[1] : fallback[1],
    typeof value[2] === "string" && value[2].trim() ? value[2] : fallback[2],
  ];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeTaxProfiles(input: unknown): TaxProfile[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  return input.filter((profile): profile is TaxProfile => {
    if (!isRecord(profile)) return false;
    if (typeof profile.id !== "string" || !profile.id.trim() || seen.has(profile.id)) return false;
    if (typeof profile.name !== "string" || !profile.name.trim()) return false;
    if (typeof profile.rateBps !== "number" || !Number.isInteger(profile.rateBps) || profile.rateBps < 0 || profile.rateBps > 10_000) return false;
    seen.add(profile.id);
    return true;
  });
}

function normalizeDiscounts(input: unknown): SavedDiscount[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  return input.filter((discount): discount is SavedDiscount => {
    if (!isRecord(discount)) return false;
    if (typeof discount.id !== "string" || !discount.id.trim() || seen.has(discount.id)) return false;
    if (typeof discount.name !== "string" || !discount.name.trim()) return false;
    if (discount.type !== "fixed" && discount.type !== "percent") return false;
    if (typeof discount.value !== "number" || !Number.isInteger(discount.value) || discount.value < 0) return false;
    if (discount.type === "percent" && discount.value > 10_000) return false;
    seen.add(discount.id);
    return true;
  });
}
