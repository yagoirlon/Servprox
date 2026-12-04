// Brazilian registration helpers: CPF/CNPJ validation, masks and address.
// Pure functions, no I/O, shared by api, web and mobile.
//
// Storage rule: documents, CEP and phone are stored as digits only.
// Display applies the mask (formatCpf/formatCnpj/formatCep/formatPhoneBr).

export type DocumentType = "PF" | "PJ";

export function onlyDigits(value: string | null | undefined): string {
  return (value ?? "").replace(/\D/g, "");
}

function allSameDigit(digits: string): boolean {
  return digits.length > 0 && [...digits].every((digit) => digit === digits[0]);
}

function checkDigit(digits: string, weights: number[]): number {
  const sum = digits
    .split("")
    .reduce((total, digit, index) => total + Number(digit) * weights[index], 0);
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

/** Validates a CPF (11 digits, check digits). Accepts masked or plain digits. */
export function isValidCpf(value: string | null | undefined): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 11 || allSameDigit(digits)) return false;
  const first = checkDigit(digits.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (first !== Number(digits[9])) return false;
  const second = checkDigit(digits.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  return second === Number(digits[10]);
}

/** Validates a CNPJ (14 digits, check digits). Accepts masked or plain digits. */
export function isValidCnpj(value: string | null | undefined): boolean {
  const digits = onlyDigits(value);
  if (digits.length !== 14 || allSameDigit(digits)) return false;
  const first = checkDigit(digits.slice(0, 12), [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  if (first !== Number(digits[12])) return false;
  const second = checkDigit(digits.slice(0, 13), [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]);
  return second === Number(digits[13]);
}

/**
 * Validates a document against its type. Returns a pt-BR error message,
 * or null when the document is empty (optional field) or valid.
 */
export function validateDocument(
  documentType: DocumentType | string | null | undefined,
  document: string | null | undefined,
): string | null {
  const digits = onlyDigits(document);
  if (!digits) return null;
  if (documentType !== "PF" && documentType !== "PJ") {
    return "Informe se o documento é CPF ou CNPJ.";
  }
  if (documentType === "PF") {
    if (digits.length !== 11) return "CPF incompleto. Digite os 11 números do CPF.";
    if (!isValidCpf(digits)) return "CPF inválido. Confira os números digitados.";
    return null;
  }
  if (digits.length !== 14) return "CNPJ incompleto. Digite os 14 números do CNPJ.";
  if (!isValidCnpj(digits)) return "CNPJ inválido. Confira os números digitados.";
  return null;
}

/** "52998224725" -> "529.982.247-25". Partial input is masked progressively. */
export function formatCpf(value: string | null | undefined): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

/** "11222333000181" -> "11.222.333/0001-81". Partial input is masked progressively. */
export function formatCnpj(value: string | null | undefined): string {
  const digits = onlyDigits(value).slice(0, 14);
  if (digits.length <= 2) return digits;
  if (digits.length <= 5) return `${digits.slice(0, 2)}.${digits.slice(2)}`;
  if (digits.length <= 8) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5)}`;
  if (digits.length <= 12) return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

/** Applies the CPF or CNPJ mask according to the document type. */
export function formatDocument(
  documentType: DocumentType | string | null | undefined,
  document: string | null | undefined,
): string {
  if (documentType === "PJ") return formatCnpj(document);
  return formatCpf(document);
}

/** "01310100" -> "01310-100". Partial input is masked progressively. */
export function formatCep(value: string | null | undefined): string {
  const digits = onlyDigits(value).slice(0, 8);
  if (digits.length <= 5) return digits;
  return `${digits.slice(0, 5)}-${digits.slice(5)}`;
}

/** CEP is valid when it has exactly 8 digits. */
export function isValidCep(value: string | null | undefined): boolean {
  return onlyDigits(value).length === 8;
}

/**
 * Brazilian phone mask with DDD. Landline (10 digits) -> "(86) 3333-0000";
 * mobile (11 digits) -> "(86) 99999-0000". Partial input is masked progressively.
 */
export function formatPhoneBr(value: string | null | undefined): string {
  const digits = onlyDigits(value).slice(0, 11);
  if (digits.length === 0) return "";
  if (digits.length <= 2) return `(${digits}`;
  if (digits.length <= 6) return `(${digits.slice(0, 2)}) ${digits.slice(2)}`;
  if (digits.length <= 10) return `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
}

/** Phone is valid with 10 (landline) or 11 (mobile) digits. */
export function isValidPhoneBr(value: string | null | undefined): boolean {
  const length = onlyDigits(value).length;
  return length === 10 || length === 11;
}

/** Strips a document to digits only, for storage. */
export function normalizeDocument(value: string | null | undefined): string | null {
  const digits = onlyDigits(value);
  return digits || null;
}

export const BRAZILIAN_STATES = [
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA",
  "MT", "MS", "MG", "PA", "PB", "PR", "PE", "PI", "RJ", "RN",
  "RS", "RO", "RR", "SC", "SP", "SE", "TO",
] as const;

export type BrazilianState = (typeof BRAZILIAN_STATES)[number];

/** Structured Brazilian address, mirroring the properties/orgs columns. */
export interface BrazilianAddress {
  postalCode?: string | null;
  street?: string | null;
  number?: string | null;
  complement?: string | null;
  neighborhood?: string | null;
  city?: string | null;
  state?: string | null;
}

export function hasStructuredAddress(address: BrazilianAddress | null | undefined): boolean {
  if (!address) return false;
  return Boolean(
    address.postalCode || address.street || address.number ||
    address.neighborhood || address.city || address.state,
  );
}

/**
 * Composes a display address from structured fields.
 * "Rua A, 123 - Centro, São Paulo - SP, CEP 01310-100".
 * Falls back to the legacy free-text address when nothing is structured.
 */
export function formatBrazilianAddress(
  address: BrazilianAddress | null | undefined,
  legacyAddress?: string | null,
): string {
  if (!address) return legacyAddress ?? "";
  const parts: string[] = [];
  const streetLine = [address.street, address.number].filter(Boolean).join(", ");
  if (streetLine) parts.push(address.complement ? `${streetLine} - ${address.complement}` : streetLine);
  else if (address.complement) parts.push(address.complement);
  if (address.neighborhood) parts.push(address.neighborhood);
  const cityLine = [address.city, address.state].filter(Boolean).join(" - ");
  if (cityLine) parts.push(cityLine);
  if (address.postalCode) parts.push(`CEP ${formatCep(address.postalCode)}`);
  if (parts.length > 0) return parts.join(", ");
  return legacyAddress ?? "";
}
