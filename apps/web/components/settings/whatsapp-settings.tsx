"use client";

// WhatsApp settings (Fase 3). Lives in the settings "Mensagens" tab, above
// the email templates. The master switch and per-event toggles are saved
// with the rest of the business settings; the provider status and the test
// send come from the API (credentials live in server env vars, never here).
// Templates are fixed in code and must be approved in Meta's WhatsApp
// Manager — this screen only turns events on/off.
import { useEffect, useState } from "react";
import { api, type BusinessSettingsDTO } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  WHATSAPP_EVENTS,
  WHATSAPP_EVENT_LABELS,
  WHATSAPP_TEMPLATES,
  type WhatsAppEvent,
} from "@ofp/shared";

export function WhatsAppSettingsCard({
  settings,
  updateSettings,
}: {
  settings: BusinessSettingsDTO;
  updateSettings: (next: BusinessSettingsDTO) => void;
}) {
  const whatsapp = settings.whatsapp;
  const [status, setStatus] = useState<{ configured: boolean; provider: string } | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [testPhone, setTestPhone] = useState("");
  const [testResult, setTestResult] = useState<string | null>(null);
  const [testError, setTestError] = useState<string | null>(null);
  const [testBusy, setTestBusy] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .whatsappStatus()
      .then((result) => {
        if (alive) setStatus(result);
      })
      .catch(() => {
        if (alive) setStatusError("Não foi possível verificar a configuração do WhatsApp.");
      });
    return () => {
      alive = false;
    };
  }, []);

  const setWhatsApp = (next: BusinessSettingsDTO["whatsapp"]) => {
    updateSettings({ ...settings, whatsapp: next });
  };

  const setEvent = (event: WhatsAppEvent, enabled: boolean) => {
    setWhatsApp({ ...whatsapp, events: { ...whatsapp.events, [event]: enabled } });
  };

  const sendTest = async () => {
    setTestResult(null);
    setTestError(null);
    setTestBusy(true);
    try {
      const result = await api.whatsappTest({ phone: testPhone.trim() });
      setTestResult(`Mensagem de teste enviada para ${result.to} (modelo ${result.templateName}).`);
    } catch (error) {
      setTestError(error instanceof Error ? error.message : "Falha ao enviar a mensagem de teste.");
    } finally {
      setTestBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>WhatsApp</CardTitle>
        <p className="text-sm text-fg-muted">
          Mensagens automáticas ao cliente: confirmação, lembrete, técnico a caminho, serviço concluído e fatura
          disponível (com o link do portal). O e-mail continua funcionando como canal secundário.
        </p>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-xl bg-surface-100 p-3 text-sm">
          {statusError ? (
            <p className="text-fg-muted">{statusError}</p>
          ) : !status ? (
            <p className="text-fg-muted">Verificando configuração…</p>
          ) : status.configured ? (
            <p>
              <strong>Configurado</strong> — provedor WhatsApp Cloud API (Meta). Os modelos precisam estar aprovados
              no WhatsApp Manager para as mensagens chegarem.
            </p>
          ) : (
            <p>
              <strong>Não configurado</strong> — defina WHATSAPP_ACCESS_TOKEN e WHATSAPP_PHONE_NUMBER_ID no servidor
              da API. Enquanto isso, as mensagens só aparecem no log do servidor (modo desenvolvimento).
            </p>
          )}
        </div>

        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={whatsapp.enabled}
            onChange={(event) => setWhatsApp({ ...whatsapp, enabled: event.target.checked })}
          />
          Enviar mensagens no WhatsApp
        </label>

        <div className="grid gap-2">
          {WHATSAPP_EVENTS.map((event) => (
            <label key={event} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5"
                checked={whatsapp.events[event]}
                disabled={!whatsapp.enabled}
                onChange={(e) => setEvent(event, e.target.checked)}
              />
              <span>
                <span className="font-semibold">{WHATSAPP_EVENT_LABELS[event]}</span>
                <span className="block text-xs text-fg-muted">
                  Modelo {WHATSAPP_TEMPLATES[event].templateName}
                </span>
              </span>
            </label>
          ))}
        </div>

        <div className="rounded-xl border border-surface-300 p-3">
          <p className="text-sm font-semibold">Envio de teste</p>
          <p className="text-xs text-fg-muted">
            Envia a mensagem de confirmação com dados de exemplo para o número informado. Exige o WhatsApp configurado
            e o modelo aprovado na Meta.
          </p>
          <div className="mt-2 flex gap-2">
            <Input
              value={testPhone}
              onChange={(event) => setTestPhone(event.target.value)}
              placeholder="(86) 99999-0000"
              aria-label="Telefone para o envio de teste"
            />
            <Button onClick={sendTest} disabled={testBusy || !testPhone.trim()}>
              {testBusy ? "Enviando…" : "Enviar teste"}
            </Button>
          </div>
          {testResult ? <p className="mt-2 text-sm text-green-600">{testResult}</p> : null}
          {testError ? <p className="mt-2 text-sm text-red">{testError}</p> : null}
        </div>
      </CardContent>
    </Card>
  );
}
