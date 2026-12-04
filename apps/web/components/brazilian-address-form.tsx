"use client";

import { useEffect, useRef, useState } from "react";
import {
  BRAZILIAN_STATES,
  formatCep,
  onlyDigits,
  type BrazilianAddress,
} from "@ofp/shared";
import { Input } from "@/components/ui/input";
import { lookupCep } from "@/lib/viacep";

type CepStatus = "idle" | "loading" | "found" | "not-found" | "offline";

const labelClass = "mb-1.5 block text-xs font-semibold text-fg-muted";

/**
 * Structured Brazilian address form with ViaCEP lookup.
 * Typing a full 8-digit CEP looks the address up automatically; the lookup
 * can also be triggered with the button. When the CEP is not found or the
 * service is down, the fields stay editable for manual entry.
 */
export function BrazilianAddressForm({
  value,
  onChange,
  idPrefix,
}: {
  value: BrazilianAddress;
  onChange: (next: BrazilianAddress) => void;
  idPrefix: string;
}) {
  const [cepStatus, setCepStatus] = useState<CepStatus>("idle");
  const lookedUpCep = useRef<string | null>(null);
  const lookupInFlight = useRef(false);

  const runLookup = async (cepDigits: string) => {
    if (lookupInFlight.current || lookedUpCep.current === cepDigits) return;
    lookupInFlight.current = true;
    lookedUpCep.current = cepDigits;
    setCepStatus("loading");
    const result = await lookupCep(cepDigits);
    lookupInFlight.current = false;
    if (result.status === "found") {
      const found = result.address;
      setCepStatus("found");
      onChange({
        ...value,
        postalCode: cepDigits,
        street: found.street || value.street,
        complement: found.complement || value.complement,
        neighborhood: found.neighborhood || value.neighborhood,
        city: found.city || value.city,
        state: found.state || value.state,
      });
      return;
    }
    // Not found or offline: keep the fields editable for manual entry.
    setCepStatus(result.status);
  };

  const cepDigits = onlyDigits(value.postalCode);
  useEffect(() => {
    if (cepDigits.length === 8) void runLookup(cepDigits);
    // Only the CEP digits drive the lookup.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cepDigits]);

  const set = (patch: Partial<BrazilianAddress>) => onChange({ ...value, ...patch });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
        <div>
          <label htmlFor={`${idPrefix}-cep`} className={labelClass}>
            CEP
          </label>
          <Input
            id={`${idPrefix}-cep`}
            inputMode="numeric"
            value={formatCep(value.postalCode)}
            onChange={(event) => {
              const digits = onlyDigits(event.target.value).slice(0, 8);
              if (digits !== cepDigits) lookedUpCep.current = null;
              setCepStatus("idle");
              set({ postalCode: digits });
            }}
            placeholder="01310-100"
            maxLength={9}
          />
        </div>
        <div className="flex items-end">
          <button
            type="button"
            disabled={cepDigits.length !== 8 || cepStatus === "loading"}
            onClick={() => void runLookup(cepDigits)}
            className="h-11 rounded-lg bg-accent px-4 text-sm font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            {cepStatus === "loading" ? "Buscando…" : "Buscar endereço"}
          </button>
        </div>
      </div>
      {cepStatus === "loading" && (
        <p className="text-xs text-fg-muted" role="status">
          Buscando endereço pelo CEP…
        </p>
      )}
      {cepStatus === "found" && (
        <p className="text-xs text-fg-muted" role="status">
          Endereço encontrado. Confira os dados antes de salvar.
        </p>
      )}
      {cepStatus === "not-found" && (
        <p className="text-xs text-yellow" role="alert">
          CEP não encontrado. Preencha o endereço manualmente.
        </p>
      )}
      {cepStatus === "offline" && (
        <p className="text-xs text-yellow" role="alert">
          Não foi possível consultar o CEP agora. Preencha o endereço manualmente.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-[1fr_120px]">
        <div>
          <label htmlFor={`${idPrefix}-street`} className={labelClass}>
            Logradouro
          </label>
          <Input
            id={`${idPrefix}-street`}
            value={value.street ?? ""}
            onChange={(event) => set({ street: event.target.value })}
            placeholder="Av. Paulista"
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-number`} className={labelClass}>
            Número
          </label>
          <Input
            id={`${idPrefix}-number`}
            value={value.number ?? ""}
            onChange={(event) => set({ number: event.target.value })}
            placeholder="1000"
          />
        </div>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-complement`} className={labelClass}>
          Complemento
        </label>
        <Input
          id={`${idPrefix}-complement`}
          value={value.complement ?? ""}
          onChange={(event) => set({ complement: event.target.value })}
          placeholder="Apto 101, sala 2…"
        />
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${idPrefix}-neighborhood`} className={labelClass}>
            Bairro
          </label>
          <Input
            id={`${idPrefix}-neighborhood`}
            value={value.neighborhood ?? ""}
            onChange={(event) => set({ neighborhood: event.target.value })}
            placeholder="Bela Vista"
          />
        </div>
        <div>
          <label htmlFor={`${idPrefix}-city`} className={labelClass}>
            Cidade
          </label>
          <Input
            id={`${idPrefix}-city`}
            value={value.city ?? ""}
            onChange={(event) => set({ city: event.target.value })}
            placeholder="São Paulo"
          />
        </div>
      </div>
      <div>
        <label htmlFor={`${idPrefix}-state`} className={labelClass}>
          UF
        </label>
        <select
          id={`${idPrefix}-state`}
          value={value.state ?? ""}
          onChange={(event) => set({ state: event.target.value || null })}
          className="h-11 w-full rounded-lg border border-border bg-surface-200 px-3 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
        >
          <option value="">Selecione</option>
          {BRAZILIAN_STATES.map((uf) => (
            <option key={uf} value={uf}>
              {uf}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
