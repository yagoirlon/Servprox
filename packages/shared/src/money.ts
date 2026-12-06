/** Single-currency installation. Never change this setting on a live ledger without auditing historical amounts. */
export type BillingCurrency = "BRL" | "USD";
export function billingCurrency(): BillingCurrency {
  return process.env.NEXT_PUBLIC_SERVPROX_CURRENCY === "BRL" ? "BRL" : "USD";
}
export function formatBillingMoney(cents: number, currency: BillingCurrency = billingCurrency()): string {
  if (currency === "BRL") return new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
  return `$${(cents / 100).toFixed(2)}`;
}

/** Accept decimal comma or point, without thousands separators, and return integer minor units. */
export function parseMoneyInput(value: string): number | null {
  const match = /^(\d+)(?:[,.](\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  const whole = Number(match[1]);
  const cents = whole * 100 + Number((match[2] ?? "").padEnd(2, "0"));
  return Number.isSafeInteger(cents) && cents <= 2147483647 ? cents : null;
}
