// Runnable check (no DB, no installed deps needed):
//   node --test test/brazil.test.ts
// The validators live in packages/shared; they are imported by relative path
// so this test runs without the workspace node_modules, like totals.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatBrazilianAddress,
  formatCep,
  formatCnpj,
  formatCpf,
  formatDocument,
  formatPhoneBr,
  isValidCep,
  isValidCnpj,
  isValidCpf,
  isValidPhoneBr,
  normalizeDocument,
  onlyDigits,
  validateDocument,
} from "../../../packages/shared/src/brazil.ts";

test("isValidCpf accepts a valid CPF and rejects bad check digits", () => {
  assert.equal(isValidCpf("529.982.247-25"), true);
  assert.equal(isValidCpf("52998224725"), true);
  assert.equal(isValidCpf("529.982.247-26"), false);
  assert.equal(isValidCpf("52998224726"), false);
});

test("isValidCpf rejects repeated digits, zeros and wrong lengths", () => {
  assert.equal(isValidCpf("111.111.111-11"), false);
  assert.equal(isValidCpf("000.000.000-00"), false);
  assert.equal(isValidCpf("5299822472"), false);
  assert.equal(isValidCpf("529982247251"), false);
  assert.equal(isValidCpf(""), false);
  assert.equal(isValidCpf(null), false);
});

test("isValidCnpj accepts valid CNPJs and rejects bad check digits", () => {
  assert.equal(isValidCnpj("11.222.333/0001-81"), true);
  assert.equal(isValidCnpj("11222333000181"), true);
  assert.equal(isValidCnpj("04.252.011/0001-10"), true);
  assert.equal(isValidCnpj("11.222.333/0001-82"), false);
});

test("isValidCnpj rejects repeated digits and wrong lengths", () => {
  assert.equal(isValidCnpj("11.111.111/1111-11"), false);
  assert.equal(isValidCnpj("00.000.000/0000-00"), false);
  assert.equal(isValidCnpj("1122233300018"), false);
  assert.equal(isValidCnpj(""), false);
  assert.equal(isValidCnpj(undefined), false);
});

test("validateDocument returns pt-BR errors and null for empty or valid", () => {
  assert.equal(validateDocument("PF", "52998224725"), null);
  assert.equal(validateDocument("PJ", "11222333000181"), null);
  assert.equal(validateDocument("PF", ""), null);
  assert.equal(validateDocument("PJ", null), null);
  assert.equal(validateDocument(null, "52998224725"), "Informe se o documento é CPF ou CNPJ.");
  assert.equal(validateDocument("PF", "52998224726"), "CPF inválido. Confira os números digitados.");
  assert.equal(validateDocument("PF", "52998224"), "CPF incompleto. Digite os 11 números do CPF.");
  assert.equal(validateDocument("PJ", "11222333000182"), "CNPJ inválido. Confira os números digitados.");
  assert.equal(validateDocument("PJ", "11222333"), "CNPJ incompleto. Digite os 14 números do CNPJ.");
});

test("formatCpf/formatCnpj mask progressively", () => {
  assert.equal(formatCpf("52998224725"), "529.982.247-25");
  assert.equal(formatCpf("52998"), "529.98");
  assert.equal(formatCpf("529982247"), "529.982.247");
  assert.equal(formatCnpj("11222333000181"), "11.222.333/0001-81");
  assert.equal(formatCnpj("11222"), "11.222");
  assert.equal(formatDocument("PF", "52998224725"), "529.982.247-25");
  assert.equal(formatDocument("PJ", "11222333000181"), "11.222.333/0001-81");
});

test("formatCep and isValidCep handle 8 digits", () => {
  assert.equal(formatCep("01310100"), "01310-100");
  assert.equal(formatCep("01310"), "01310");
  assert.equal(isValidCep("01310-100"), true);
  assert.equal(isValidCep("0131010"), false);
});

test("formatPhoneBr masks landline and mobile with DDD", () => {
  assert.equal(formatPhoneBr("86999990000"), "(86) 99999-0000");
  assert.equal(formatPhoneBr("8633330000"), "(86) 3333-0000");
  assert.equal(formatPhoneBr("86999"), "(86) 999");
  assert.equal(formatPhoneBr(""), "");
  assert.equal(isValidPhoneBr("(86) 99999-0000"), true);
  assert.equal(isValidPhoneBr("(86) 3333-0000"), true);
  assert.equal(isValidPhoneBr("869999900"), false); // 9 digits: neither landline nor mobile
  assert.equal(isValidPhoneBr("869999900000"), false); // 12 digits: too long
});

test("normalizeDocument and onlyDigits keep digits only", () => {
  assert.equal(normalizeDocument("529.982.247-25"), "52998224725");
  assert.equal(normalizeDocument(""), null);
  assert.equal(normalizeDocument(null), null);
  assert.equal(onlyDigits("(86) 99999-0000"), "86999990000");
});

test("formatBrazilianAddress composes structured fields and falls back to legacy", () => {
  assert.equal(
    formatBrazilianAddress({
      street: "Av. Paulista",
      number: "1000",
      complement: "Apto 101",
      neighborhood: "Bela Vista",
      city: "São Paulo",
      state: "SP",
      postalCode: "01310100",
    }),
    "Av. Paulista, 1000 - Apto 101, Bela Vista, São Paulo - SP, CEP 01310-100",
  );
  assert.equal(
    formatBrazilianAddress({ city: "Teresina", state: "PI" }, "Endereço antigo"),
    "Teresina - PI",
  );
  assert.equal(formatBrazilianAddress({}, "Endereço antigo"), "Endereço antigo");
  assert.equal(formatBrazilianAddress(null, null), "");
});
