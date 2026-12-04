"use client";

// WhatsApp on the customer page (Fase 3): the opt-out toggle and the
// delivery history. The toggle patches the customer; the history lists
// whatsapp_deliveries for this customer, newest first.
import { useEffect, useState } from "react";
import { api, type WhatsAppDeliveryDTO } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { WHATSAPP_EVENT_LABELS } from "@ofp/shared";

const STATUS_LABELS: Record<string, string> = {
  sent: "Enviada",
  failed: "Falhou",
  pending: "Pendente",
  skipped: "Não enviada",
};

export function CustomerWhatsApp({ customerId, initialOptOut }: { customerId: string; initialOptOut: boolean }) {
  const [optOut, setOptOut] = useState(initialOptOut);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deliveries, setDeliveries] = useState<WhatsAppDeliveryDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api
      .whatsappDeliveries({ customerId })
      .then((rows) => {
        if (alive) setDeliveries(rows);
      })
      .catch(() => {
        if (alive) setLoadError("Não foi possível carregar o histórico de WhatsApp.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [customerId]);

  const toggleOptOut = async (checked: boolean) => {
    setOptOut(checked);
    setSaving(true);
    setSaveError(null);
    try {
      await api.patchCustomer(customerId, { whatsappOptOut: checked });
    } catch {
      setOptOut(!checked);
      setSaveError("Não foi possível salvar a preferência de WhatsApp.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>WhatsApp</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={optOut}
            disabled={saving}
            onChange={(event) => void toggleOptOut(event.target.checked)}
          />
          <span>
            <span className="font-semibold">Não receber mensagens no WhatsApp</span>
            <span className="block text-xs text-fg-muted">
              Com esta opção marcada, nenhum envio automático de WhatsApp é feito para este cliente.
            </span>
          </span>
        </label>
        {saveError ? <p className="text-sm text-red">{saveError}</p> : null}

        <div>
          <p className="text-sm font-semibold">Histórico de envios</p>
          {loading ? (
            <p className="text-sm text-fg-muted py-4 text-center">Carregando…</p>
          ) : loadError ? (
            <p className="text-sm text-red py-4">{loadError}</p>
          ) : deliveries.length === 0 ? (
            <p className="text-sm text-fg-muted py-4 text-center">Nenhuma mensagem de WhatsApp enviada ainda.</p>
          ) : (
            <ul className="space-y-3">
              {deliveries.map((delivery) => (
                <li key={delivery.id} className="rounded-lg bg-surface-100 p-3">
                  <p className="text-sm font-semibold">
                    {WHATSAPP_EVENT_LABELS[delivery.event] ?? delivery.event} · {STATUS_LABELS[delivery.status] ?? delivery.status}
                  </p>
                  <p className="text-xs text-fg-muted">
                    {new Date(delivery.createdAt).toLocaleString("pt-BR")} · para {delivery.recipient}
                    {delivery.messageId ? ` · id ${delivery.messageId}` : ""}
                  </p>
                  <p className="mt-1 text-sm text-fg">{delivery.body}</p>
                  {delivery.error ? <p className="mt-1 text-xs text-red">{delivery.error}</p> : null}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
