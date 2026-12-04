// ViaCEP address lookup (public API, no key needed).
// Returns null for an invalid/unknown CEP or when the service is unreachable,
// so the caller always falls back to manual entry.

export interface ViaCepAddress {
  street: string;
  complement: string;
  neighborhood: string;
  city: string;
  state: string;
}

export type CepLookupResult =
  | { status: "found"; address: ViaCepAddress }
  | { status: "not-found" }
  | { status: "offline" };

/**
 * Looks an address up by CEP. Never throws: "not-found" means the CEP does
 * not exist, "offline" means the service could not be reached, and the
 * caller falls back to manual entry in both cases.
 */
export async function lookupCep(cep: string): Promise<CepLookupResult> {
  const digits = cep.replace(/\D/g, "");
  if (digits.length !== 8) return { status: "not-found" };
  let res: Response;
  try {
    res = await fetch(`https://viacep.com.br/ws/${digits}/json/`);
  } catch {
    return { status: "offline" };
  }
  if (!res.ok) return { status: "offline" };
  const data = await res.json().catch(() => null);
  if (!data || data.erro) return { status: "not-found" };
  return {
    status: "found",
    address: {
      street: data.logradouro ?? "",
      complement: data.complemento ?? "",
      neighborhood: data.bairro ?? "",
      city: data.localidade ?? "",
      state: data.uf ?? "",
    },
  };
}
