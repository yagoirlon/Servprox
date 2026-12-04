"use client";

import { useEffect, useState } from "react";
import type { BrazilianAddress, PropertyDTO } from "@ofp/shared";
import { formatBrazilianAddress, formatCep } from "@ofp/shared";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { BrazilianAddressForm } from "@/components/brazilian-address-form";

/**
 * Customer properties (service addresses), Fase 1.
 * Lists the customer's properties and adds a new one with structured
 * address + ViaCEP lookup. The legacy free-text address is composed on the
 * server when only structured fields are sent.
 */
export function CustomerProperties({ customerId }: { customerId: string }) {
  const [properties, setProperties] = useState<PropertyDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [address, setAddress] = useState<BrazilianAddress>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .properties(customerId)
      .then((rows) => {
        if (!cancelled) setProperties(rows);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [customerId]);

  async function save() {
    if (!formatBrazilianAddress(address)) {
      setError("Informe o endereço do imóvel.");
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const created = await api.createProperty({ customerId, ...address });
      setProperties((prev) => [created, ...prev]);
      setShowForm(false);
      setAddress({});
    } catch {
      setError("Não foi possível salvar o imóvel. Verifique os campos e tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>Imóveis ({properties.length})</CardTitle>
            <p className="mt-1 text-xs text-fg-muted">
              Endereços de atendimento do cliente, com CEP e busca automática.
            </p>
          </div>
          <Button size="sm" variant="secondary" onClick={() => setShowForm((value) => !value)}>
            {showForm ? "Fechar" : "Adicionar imóvel"}
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {showForm && (
          <div className="mb-5 rounded-xl border border-border bg-surface-200 p-4">
            <BrazilianAddressForm
              value={address}
              onChange={setAddress}
              idPrefix="customer-property"
            />
            {error && <p className="mt-3 text-sm text-red">{error}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setShowForm(false);
                  setAddress({});
                  setError(null);
                }}
              >
                Cancelar
              </Button>
              <Button type="button" disabled={saving} onClick={() => void save()}>
                {saving ? "Salvando…" : "Salvar imóvel"}
              </Button>
            </div>
          </div>
        )}
        {loading ? (
          <p className="py-6 text-center text-sm text-fg-muted">Carregando imóveis…</p>
        ) : properties.length === 0 ? (
          <p className="py-6 text-center text-sm text-fg-muted">
            Nenhum imóvel cadastrado para este cliente.
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {properties.map((property) => (
              <div
                key={property.id}
                className="rounded-lg bg-surface-200 px-3 py-2.5"
              >
                <p className="text-sm text-fg">
                  {formatBrazilianAddress(property, property.address)}
                </p>
                {property.postalCode && (
                  <p className="mt-0.5 text-xs text-fg-muted">
                    CEP {formatCep(property.postalCode)}
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
