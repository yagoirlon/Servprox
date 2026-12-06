/** Single-currency installation. Never change this setting on a live ledger without auditing historical amounts. */
export type BillingCurrency = "BRL" | "USD";
export function billingCurrency(): BillingCurrency {
  return typeof process !== "undefined" && process.env.NEXT_PUBLIC_SERVPROX_CURRENCY === "BRL" ? "BRL" : "USD";
}
export function formatBillingMoney(cents: number, currency: BillingCurrency = billingCurrency()): string {
  if (currency === "BRL") return new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(cents/100);
  return `$${(cents / 100).toFixed(2)}`;
}
