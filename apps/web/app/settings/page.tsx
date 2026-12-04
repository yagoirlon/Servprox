"use client";

import type React from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api, type BusinessSettingsDTO, type OrgSettingsDTO } from "@/lib/api";
import {
  formatBrazilianAddress,
  formatCnpj,
  formatPhoneBr,
  hasStructuredAddress,
  isValidCnpj,
  type BrazilianAddress,
} from "@ofp/shared";
import { normalizeServiceAreas, validateBusinessHours } from "@/lib/business-settings-form";
import { estimateDocumentHtml, invoiceDocumentHtml } from "@/lib/document-data";
import { DocumentPreviewWorkbench, type DocumentPreviewItem } from "@/components/document-preview-workbench";
import { BrazilianAddressForm } from "@/components/brazilian-address-form";
import { MessageTemplatesEditor } from "@/components/settings/message-templates-editor";
import { WhatsAppSettingsCard } from "@/components/settings/whatsapp-settings";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/page-header";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";

type Tab = "company" | "hours" | "areas" | "invoice" | "estimate" | "payments" | "taxes" | "messages" | "numbering" | "portal" | "team";

const TABS: { id: Tab; label: string }[] = [
  { id: "company", label: "Empresa" },
  { id: "hours", label: "Horário de funcionamento" },
  { id: "areas", label: "Áreas de atendimento" },
  { id: "invoice", label: "Faturas" },
  { id: "estimate", label: "Orçamentos" },
  { id: "payments", label: "Pagamentos" },
  { id: "taxes", label: "Impostos e descontos" },
  { id: "messages", label: "Mensagens" },
  { id: "numbering", label: "Numeração" },
  { id: "portal", label: "Portal" },
  { id: "team", label: "Equipe" },
];

const TAB_GROUPS: { label: string; tabs: Tab[] }[] = [
  { label: "Empresa", tabs: ["company", "hours", "areas", "team"] },
  { label: "Vendas e pagamentos", tabs: ["invoice", "estimate", "payments", "taxes"] },
  { label: "Experiência do cliente", tabs: ["messages", "numbering", "portal"] },
];

interface User {
  id: string;
  name: string;
  email: string;
  role: string;
}

export default function SettingsPage() {
  const [tab, setTab] = useState<Tab>("company");

  useEffect(() => {
    const section = new URLSearchParams(window.location.search).get("section") as Tab | null;
    if (TABS.some((item) => item.id === section)) setTab(section!);
  }, []);
  const [dirty, setDirty] = useState(false);

  const selectTab = (next: Tab) => {
    if (next === "team" && dirty && !window.confirm("Descartar as configurações da empresa não salvas?")) return;
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("section", next);
    window.history.replaceState({}, "", url);
  };

  return (
    <div>
      <PageHeader
        title="Configurações"
        description="Configure as regras da empresa que regem faturas, orçamentos, pagamentos, documentos, o portal do cliente e o acesso da equipe."
      />

      <div className="grid gap-6 xl:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="rounded-xl border border-border bg-surface-200 p-2">
          <nav aria-label="Configurações da empresa" className="grid gap-4 sm:grid-cols-3 xl:grid-cols-1">
            {TAB_GROUPS.map((group) => (
              <div key={group.label}>
                <p className="px-2 py-1 text-xs font-bold uppercase tracking-wide text-fg-dim">{group.label}</p>
                <div className="grid gap-1">
                  {group.tabs.map((id) => {
                    const item = TABS.find((candidate) => candidate.id === id)!;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-current={tab === id ? "page" : undefined}
                        onClick={() => selectTab(id)}
                        className={`min-h-10 rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 ${
                          tab === id ? "bg-accent text-surface-100" : "text-fg-muted hover:bg-surface-300 hover:text-fg"
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
            <div>
              <p className="px-2 py-1 text-xs font-bold uppercase tracking-wide text-fg-dim">Conexões</p>
              <Link className="block min-h-10 rounded-lg px-3 py-2 text-sm font-medium text-fg-muted hover:bg-surface-300 hover:text-fg" href="/integrations">
                Integrações
              </Link>
            </div>
          </nav>
        </aside>

        {tab === "team" ? <TeamTab /> : <BusinessSettingsTab tab={tab} onDirtyChange={setDirty} />}
      </div>
    </div>
  );
}

function BusinessSettingsTab({ tab, onDirtyChange }: { tab: Exclude<Tab, "team">; onDirtyChange: (dirty: boolean) => void }) {
  const [org, setOrg] = useState<OrgSettingsDTO | null>(null);
  const [form, setForm] = useState<OrgSettingsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [logoBusy, setLogoBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ReturnType<typeof validateBusinessHours>>({});

  useEffect(() => {
    let cancelled = false;
    api.org()
      .then((row) => {
        if (cancelled) return;
        setOrg(row);
        setForm(row);
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : "Não foi possível carregar as configurações da empresa");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, []);

  const dirty = Boolean(org && form && JSON.stringify(org) !== JSON.stringify(form));

  useEffect(() => {
    onDirtyChange(dirty);
    const warn = (event: BeforeUnloadEvent) => {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      onDirtyChange(false);
    };
  }, [dirty, onDirtyChange]);

  const updateOrg = <K extends keyof OrgSettingsDTO>(key: K, value: OrgSettingsDTO[K]) => {
    setForm((prev) => prev ? { ...prev, [key]: value } : prev);
  };

  const updateSettings = (next: BusinessSettingsDTO) => {
    setForm((prev) => prev ? { ...prev, businessSettings: next } : prev);
  };

  const uploadLogo = async (file: File) => {
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setError("Escolha uma imagem de logotipo PNG, JPEG ou WebP.");
      return false;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError("Escolha um logotipo menor que 2 MB.");
      return false;
    }
    setLogoBusy(true);
    setError(null);
    setMessage(null);
    try {
      const row = await api.uploadOrgLogo(file);
      setOrg((current) => current ? { ...current, logoUrl: row.logoUrl } : row);
      setForm((current) => current ? { ...current, logoUrl: row.logoUrl } : row);
      setMessage("Logotipo da empresa enviado e adicionado aos documentos do cliente.");
      return true;
    } catch {
      setError("Não foi possível enviar o logotipo. Verifique a imagem e tente novamente.");
      return false;
    } finally {
      setLogoBusy(false);
    }
  };

  const removeLogo = async () => {
    setLogoBusy(true);
    setError(null);
    setMessage(null);
    try {
      const row = await api.deleteOrgLogo();
      setOrg((current) => current ? { ...current, logoUrl: null } : row);
      setForm((current) => current ? { ...current, logoUrl: null } : row);
      setMessage("Logotipo da empresa removido. Os documentos do cliente usarão as iniciais da marca.");
    } catch {
      setError("Não foi possível remover o logotipo. Tente novamente.");
    } finally {
      setLogoBusy(false);
    }
  };

  const save = async () => {
    if (!form) return;
    const nextFieldErrors = validateBusinessHours(form.businessSettings.businessHours);
    setFieldErrors(nextFieldErrors);
    if (Object.keys(nextFieldErrors).length > 0) {
      setError("Corrija o horário de funcionamento destacado antes de salvar.");
      return;
    }
    if (form.document && !isValidCnpj(form.document)) {
      setError("CNPJ inválido. Confira os 14 números do CNPJ da empresa.");
      return;
    }
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      // The display address in documents is composed from the structured
      // fields when they are filled; otherwise the legacy address is kept.
      const structuredAddress: BrazilianAddress = {
        postalCode: form.postalCode,
        street: form.street,
        number: form.number,
        complement: form.complement,
        neighborhood: form.neighborhood,
        city: form.city,
        state: form.state,
      };
      const composedAddress = hasStructuredAddress(structuredAddress)
        ? formatBrazilianAddress(structuredAddress, form.publicAddress)
        : (form.publicAddress ?? "");
      const row = await api.patchOrg({
        name: form.name,
        timezone: form.timezone,
        logoUrl: form.logoUrl || null,
        brandColor: form.brandColor || "#22C55E",
        documentFooter: form.documentFooter || null,
        publicEmail: form.publicEmail || null,
        publicPhone: form.publicPhone || null,
        publicAddress: composedAddress || null,
        document: form.document || null,
        postalCode: form.postalCode || null,
        street: form.street || null,
        number: form.number || null,
        complement: form.complement || null,
        neighborhood: form.neighborhood || null,
        city: form.city || null,
        state: form.state || null,
        removeOpenFieldProAttribution: form.removeOpenFieldProAttribution,
        businessSettings: form.businessSettings,
      });
      setOrg(row);
      setForm(row);
      setMessage("Configurações da empresa salvas.");
    } catch (err) {
      setError("Não foi possível salvar as configurações. Suas alterações continuam aqui; verifique os campos e tente novamente.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader><CardTitle>Carregando configurações</CardTitle></CardHeader>
        <CardContent><Skeleton className="h-6 w-64" /></CardContent>
      </Card>
    );
  }

  if (!org || !form) {
    return (
      <Card className="border-red/30 bg-red/5">
        <CardContent className="p-4"><p className="text-sm text-red">{error ?? "Não foi possível carregar as configurações da empresa."}</p></CardContent>
      </Card>
    );
  }

  const settings = form.businessSettings;

  return (
    <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[minmax(0,1fr)_480px]">
      <Card>
        <CardHeader>
          <CardTitle>{TABS.find((item) => item.id === tab)?.label}</CardTitle>
        </CardHeader>
        <CardContent>
          {tab === "company" && <CompanySection form={form} updateOrg={updateOrg} updateSettings={updateSettings} logoBusy={logoBusy} onUploadLogo={uploadLogo} onRemoveLogo={removeLogo} />}
          {tab === "hours" && <BusinessHoursSection settings={settings} updateSettings={updateSettings} errors={fieldErrors} />}
          {tab === "areas" && <ServiceAreasSection settings={settings} updateSettings={updateSettings} />}
          {tab === "invoice" && <InvoiceSection settings={settings} updateSettings={updateSettings} />}
          {tab === "estimate" && <EstimateSection settings={settings} updateSettings={updateSettings} />}
          {tab === "payments" && <PaymentsSection settings={settings} updateSettings={updateSettings} />}
          {tab === "taxes" && <TaxesSection settings={settings} updateSettings={updateSettings} />}
          {tab === "messages" && (
            <div className="grid gap-6">
              <WhatsAppSettingsCard settings={settings} updateSettings={updateSettings} />
              <MessageTemplatesEditor settings={settings} updateSettings={updateSettings} companyName={org.name} />
            </div>
          )}
          {tab === "numbering" && <NumberingSection settings={settings} updateSettings={updateSettings} />}
          {tab === "portal" && <PortalSection settings={settings} updateSettings={updateSettings} />}

          {(message || error) && <p aria-live="polite" role={error ? "alert" : "status"} className={`mt-4 text-sm ${error ? "text-red" : "text-green"}`}>{error ?? message}</p>}

          <div className="mt-6 flex gap-2">
            <Button onClick={save} disabled={saving || !dirty}>{saving ? "Salvando…" : "Salvar configurações"}</Button>
            <Button variant="secondary" onClick={() => { setForm(org); setError(null); setMessage(null); setFieldErrors({}); }} disabled={saving || !dirty}>Redefinir</Button>
          </div>
        </CardContent>
      </Card>

      <SettingsPreview form={form} tab={tab} />
    </div>
  );
}

function CompanySection({ form, updateOrg, updateSettings, logoBusy, onUploadLogo, onRemoveLogo }: {
  form: OrgSettingsDTO;
  updateOrg: <K extends keyof OrgSettingsDTO>(key: K, value: OrgSettingsDTO[K]) => void;
  updateSettings: (settings: BusinessSettingsDTO) => void;
  logoBusy: boolean;
  onUploadLogo: (file: File) => Promise<boolean>;
  onRemoveLogo: () => Promise<void>;
}) {
  const settings = form.businessSettings;
  const [localLogo, setLocalLogo] = useState<string | null>(null);

  useEffect(() => () => {
    if (localLogo) URL.revokeObjectURL(localLogo);
  }, [localLogo]);

  const chooseLogo = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const previewUrl = URL.createObjectURL(file);
    setLocalLogo(previewUrl);
    const uploaded = await onUploadLogo(file);
    if (uploaded) setLocalLogo(null);
  };

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-border bg-surface-200 p-4 md:col-span-2">
        {localLogo || form.logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={localLogo ?? form.logoUrl ?? ""} alt={`Pré-visualização do logotipo de ${form.name}`} className="h-20 w-20 rounded-xl border border-border bg-white object-contain p-2" />
        ) : (
          <div className="grid h-20 w-20 place-items-center rounded-xl text-xl font-black text-white" style={{ backgroundColor: form.brandColor }}>{form.name.slice(0, 2).toUpperCase()}</div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-fg">Logotipo da empresa</p>
          <p className="mt-1 text-xs text-fg-muted">PNG, JPEG ou WebP de até 2 MB. Ele aparece automaticamente em faturas e orçamentos.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <label className="inline-flex min-h-9 cursor-pointer items-center rounded-lg bg-accent px-3 text-sm font-semibold text-white hover:opacity-90">
              {logoBusy ? "Enviando…" : form.logoUrl ? "Substituir logotipo" : "Enviar logotipo"}
              <input className="sr-only" type="file" accept="image/png,image/jpeg,image/webp" onChange={chooseLogo} disabled={logoBusy} />
            </label>
            {form.logoUrl ? <Button type="button" size="sm" variant="secondary" onClick={onRemoveLogo} disabled={logoBusy}>Remover logotipo</Button> : null}
          </div>
        </div>
      </div>
      <TextField label="Nome da empresa" name="organization" autoComplete="organization" value={form.name} onChange={(value) => updateOrg("name", value)} />
      <TextField label="Fuso horário" name="timezone" value={form.timezone} onChange={(value) => {
        updateOrg("timezone", value);
        updateSettings({ ...settings, businessHours: { ...settings.businessHours, timezone: value } });
      }} />
      <label className="grid gap-1.5 text-sm text-fg-muted">
        Cor da marca
        <div className="flex gap-2">
          <Input name="brandColor" value={form.brandColor} onChange={(event) => updateOrg("brandColor", event.target.value)} />
          <input
            aria-label="Seletor de cor da marca"
            type="color"
            value={form.brandColor}
            onChange={(event) => updateOrg("brandColor", event.target.value)}
            className="h-10 w-14 rounded-lg border border-border bg-surface-200 p-1"
          />
        </div>
      </label>
      <div>
        <TextField label="URL do logotipo hospedado (opcional)" name="logoUrl" type="url" autoComplete="url" value={form.logoUrl ?? ""} onChange={(value) => updateOrg("logoUrl", value || null)} placeholder="https://example.com/logo.png" />
        <p className="mt-1 text-xs text-fg-dim">Você pode colar uma imagem já hospedada em vez de enviar um arquivo.</p>
      </div>
      <TextField label="E-mail público" name="email" type="email" autoComplete="email" value={form.publicEmail ?? ""} onChange={(value) => updateOrg("publicEmail", value || null)} />
      <label className="grid gap-1.5 text-sm text-fg-muted">
        Telefone público
        <Input
          name="tel"
          type="tel"
          autoComplete="tel"
          value={form.publicPhone ?? ""}
          onChange={(event) => updateOrg("publicPhone", formatPhoneBr(event.target.value) || null)}
          placeholder="(86) 99999-0000"
        />
      </label>
      <label className="grid gap-1.5 text-sm text-fg-muted">
        CNPJ
        <Input
          name="cnpj"
          inputMode="numeric"
          value={formatCnpj(form.document)}
          onChange={(event) => updateOrg("document", event.target.value.replace(/\D/g, "").slice(0, 14) || null)}
          placeholder="11.222.333/0001-81"
          maxLength={18}
        />
      </label>
      <div className="md:col-span-2">
        <p className="mb-3 text-sm font-semibold text-fg">Endereço da empresa</p>
        <BrazilianAddressForm
          value={{
            postalCode: form.postalCode,
            street: form.street,
            number: form.number,
            complement: form.complement,
            neighborhood: form.neighborhood,
            city: form.city,
            state: form.state,
          }}
          onChange={(address) => {
            updateOrg("postalCode", address.postalCode || null);
            updateOrg("street", address.street || null);
            updateOrg("number", address.number || null);
            updateOrg("complement", address.complement || null);
            updateOrg("neighborhood", address.neighborhood || null);
            updateOrg("city", address.city || null);
            updateOrg("state", address.state || null);
          }}
          idPrefix="org-address"
        />
        <p className="mt-2 text-xs text-fg-dim">
          O endereço exibido em faturas e orçamentos é montado a partir destes campos.
          {form.publicAddress && !hasStructuredAddress({
            postalCode: form.postalCode,
            street: form.street,
            number: form.number,
            neighborhood: form.neighborhood,
            city: form.city,
            state: form.state,
          })
            ? ` Endereço atual nos documentos: ${form.publicAddress}.`
            : ""}
        </p>
      </div>
      <label className="flex items-center gap-2 text-sm text-fg-muted md:col-span-2">
        <input
          type="checkbox"
          checked={form.removeOpenFieldProAttribution}
          onChange={(event) => updateOrg("removeOpenFieldProAttribution", event.target.checked)}
        />
        Remover a atribuição do Servprox nos documentos voltados ao cliente
      </label>
    </div>
  );
}

const WORK_DAYS = [
  ["sun", "Dom"], ["mon", "Seg"], ["tue", "Ter"], ["wed", "Qua"],
  ["thu", "Qui"], ["fri", "Sex"], ["sat", "Sáb"],
] as const;

function BusinessHoursSection({ settings, updateSettings, errors }: SettingsProps & { errors: ReturnType<typeof validateBusinessHours> }) {
  const hours = settings.businessHours;
  const updateHours = (next: Partial<typeof hours>) => updateSettings({ ...settings, businessHours: { ...hours, ...next } });

  return (
    <div className="grid gap-6">
      <fieldset>
        <legend className="text-sm font-medium text-fg">Dias de trabalho</legend>
        <p className="mt-1 text-sm text-fg-muted">Escolha os dias em que os clientes normalmente podem agendar serviços.</p>
        <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-7">
          {WORK_DAYS.map(([value, label]) => (
            <label key={value} className={`grid min-h-11 cursor-pointer place-items-center rounded-lg border px-2 text-sm font-medium ${hours.workDays.includes(value) ? "border-accent bg-accent-muted text-accent" : "border-border bg-surface-200 text-fg-muted"}`}>
              <input
                className="sr-only"
                type="checkbox"
                checked={hours.workDays.includes(value)}
                onChange={(event) => updateHours({ workDays: event.target.checked ? [...hours.workDays, value] : hours.workDays.filter((day) => day !== value) })}
              />
              {label}
            </label>
          ))}
        </div>
        {errors.workDays && <p className="mt-2 text-sm text-red">{errors.workDays}</p>}
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="grid gap-1.5 text-sm text-fg-muted">
          Horário de abertura
          <Input name="openingTime" type="time" value={hours.startTime} onChange={(event) => updateHours({ startTime: event.target.value })} />
        </label>
        <label className="grid gap-1.5 text-sm text-fg-muted">
          Horário de fechamento
          <Input aria-invalid={Boolean(errors.endTime)} aria-describedby={errors.endTime ? "closing-time-error" : undefined} name="closingTime" type="time" value={hours.endTime} onChange={(event) => updateHours({ endTime: event.target.value })} />
          {errors.endTime && <span id="closing-time-error" className="text-sm text-red">{errors.endTime}</span>}
        </label>
      </div>
      <p className="rounded-lg border border-border bg-surface-200 p-3 text-sm text-fg-muted">Os horários usam <strong className="text-fg">{hours.timezone}</strong>, sincronizados com o fuso horário da empresa.</p>
    </div>
  );
}

function ServiceAreasSection({ settings, updateSettings }: SettingsProps) {
  const [draft, setDraft] = useState("");
  const addAreas = () => {
    const next = normalizeServiceAreas([...settings.serviceAreas, ...draft.split(",")]);
    updateSettings({ ...settings, serviceAreas: next });
    setDraft("");
  };

  return (
    <div>
      <p className="text-sm text-fg-muted">Adicione CEPs, cidades, municípios ou territórios nomeados. Separe várias entradas com vírgulas.</p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Input
          aria-label="Área de atendimento"
          name="serviceArea"
          placeholder="01310-100 ou São Paulo"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addAreas(); } }}
        />
        <Button type="button" variant="secondary" disabled={!draft.trim() || settings.serviceAreas.length >= 50} onClick={addAreas}>Adicionar área</Button>
      </div>
      {settings.serviceAreas.length === 0 ? (
        <div className="mt-5 rounded-xl border border-dashed border-border p-6 text-center text-sm text-fg-muted">Nenhuma área de atendimento adicionada. Adicione os locais que sua equipe atende.</div>
      ) : (
        <ul className="mt-5 flex flex-wrap gap-2" aria-label="Áreas de atendimento configuradas">
          {settings.serviceAreas.map((area) => (
            <li key={area} className="flex items-center gap-2 rounded-lg border border-border bg-surface-200 px-3 py-2 text-sm text-fg">
              <span className="break-words">{area}</span>
              <button
                type="button"
                aria-label={`Remover ${area}`}
                className="rounded text-fg-dim hover:text-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
                onClick={() => updateSettings({ ...settings, serviceAreas: settings.serviceAreas.filter((item) => item !== area) })}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-fg-dim">{settings.serviceAreas.length} de 50 áreas</p>
    </div>
  );
}

function InvoiceSection({ settings, updateSettings }: SettingsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <p className="rounded-lg border border-border bg-surface-200 px-3 py-2 text-xs text-fg-muted md:col-span-2">O logotipo e o nome da sua empresa sempre são incluídos. Altere o logotipo em Configurações da empresa.</p>
      <SelectField label="Prazo de vencimento" value={settings.invoice.dueTerm} onChange={(value) => updateSettings({ ...settings, invoice: { ...settings.invoice, dueTerm: value as BusinessSettingsDTO["invoice"]["dueTerm"] } })}>
        <option value="on_receipt">Vencimento no recebimento</option>
        <option value="work_start">Vencimento no início do trabalho</option>
        <option value="work_completion">Vencimento na conclusão</option>
        <option value="net_days">Prazo em dias</option>
      </SelectField>
      <NumberField label="Dias de prazo" value={settings.invoice.netDays} onChange={(value) => updateSettings({ ...settings, invoice: { ...settings.invoice, netDays: value } })} />
      <SelectField label="Formato de visualização do cliente" value={settings.invoice.format} onChange={(value) => updateSettings({ ...settings, invoice: { ...settings.invoice, format: value as BusinessSettingsDTO["invoice"]["format"] } })}>
        <option value="email">Otimizado para e-mail</option>
        <option value="envelope">Otimizado para envelope / impressão</option>
      </SelectField>
      <TextField label="Dias de lembrete" value={settings.invoice.reminderDays.join(", ")} onChange={(value) => updateSettings({ ...settings, invoice: { ...settings.invoice, reminderDays: splitCsv(value).map((item) => Number(item)).filter(Number.isFinite) } })} />
      <TextArea label="Mensagem padrão da fatura" value={settings.invoice.defaultMessage} onChange={(value) => updateSettings({ ...settings, invoice: { ...settings.invoice, defaultMessage: value } })} />
      <TextArea label="Instruções de pagamento" value={settings.invoice.paymentInstructions} onChange={(value) => updateSettings({ ...settings, invoice: { ...settings.invoice, paymentInstructions: value } })} />
      <VisibilityGroup
        title="Visualização da fatura pelo cliente"
        values={settings.invoice.visibility}
        labels={{
          showBusinessInfo: "Dados de contato da empresa",
          showCustomerInfo: "Dados do cliente",
          showJobInfo: "Dados do serviço",
          showLineItems: "Itens",
          showLineItemPrices: "Preços dos itens",
          showPayments: "Pagamentos",
          showBalance: "Saldo",
        }}
        onChange={(visibility) => updateSettings({ ...settings, invoice: { ...settings.invoice, visibility } })}
      />
    </div>
  );
}

function EstimateSection({ settings, updateSettings }: SettingsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <p className="rounded-lg border border-border bg-surface-200 px-3 py-2 text-xs text-fg-muted md:col-span-2">O logotipo e o nome da sua empresa sempre são incluídos. Altere o logotipo em Configurações da empresa.</p>
      <NumberField label="Dias padrão de validade" value={settings.estimate.expirationDays} onChange={(value) => updateSettings({ ...settings, estimate: { ...settings.estimate, expirationDays: value } })} />
      <SelectField label="Modo de aprovação" value={settings.estimate.approvalMode} onChange={(value) => updateSettings({ ...settings, estimate: { ...settings.estimate, approvalMode: value as BusinessSettingsDTO["estimate"]["approvalMode"] } })}>
        <option value="single_option">Aprovação de opção única</option>
        <option value="multiple_options">Aprovação de múltiplas opções</option>
      </SelectField>
      <SelectField label="Modo de sinal" value={settings.estimate.depositMode} onChange={(value) => updateSettings({ ...settings, estimate: { ...settings.estimate, depositMode: value as BusinessSettingsDTO["estimate"]["depositMode"] } })}>
        <option value="none">Sem sinal</option>
        <option value="fixed">Valor fixo</option>
        <option value="percent">Percentual</option>
      </SelectField>
      <NumberField label="Valor do sinal" value={settings.estimate.depositValue} onChange={(value) => updateSettings({ ...settings, estimate: { ...settings.estimate, depositValue: value } })} />
      <TextField label="Rótulos das opções" value={settings.estimate.optionLabels.join(", ")} onChange={(value) => {
        const labels = splitCsv(value);
        updateSettings({ ...settings, estimate: { ...settings.estimate, optionLabels: [labels[0] || "Good", labels[1] || "Better", labels[2] || "Best"] } });
      }} />
      <label className="flex items-center gap-2 text-sm text-fg-muted">
        <input
          type="checkbox"
          checked={settings.estimate.signatureRequired}
          onChange={(event) => updateSettings({ ...settings, estimate: { ...settings.estimate, signatureRequired: event.target.checked } })}
        />
        Exigir assinatura do cliente
      </label>
      <TextArea label="Mensagem padrão do orçamento" value={settings.estimate.defaultMessage} onChange={(value) => updateSettings({ ...settings, estimate: { ...settings.estimate, defaultMessage: value } })} />
      <VisibilityGroup
        title="Visualização do orçamento pelo cliente"
        values={settings.estimate.visibility}
        labels={{
          showBusinessInfo: "Dados de contato da empresa",
          showCustomerInfo: "Dados do cliente",
          showJobInfo: "Dados do serviço",
          showLineItems: "Itens",
          showLineItemPrices: "Preços dos itens",
          showOptionSummary: "Resumo Boa / Melhor / Ótima",
        }}
        onChange={(visibility) => updateSettings({ ...settings, estimate: { ...settings.estimate, visibility } })}
      />
    </div>
  );
}

function PaymentsSection({ settings, updateSettings }: SettingsProps) {
  const set = (key: keyof BusinessSettingsDTO["payments"], value: boolean) =>
    updateSettings({ ...settings, payments: { ...settings.payments, [key]: value } });
  const payments = settings.payments;
  const methodRows = [
    { id: "online" as const, label: "Pagar on-line", enabled: payments.onlinePaymentsEnabled },
    { id: "cash" as const, label: "Dinheiro", enabled: payments.allowManualCash },
    { id: "check" as const, label: "Cheque", enabled: payments.allowManualCheck },
    { id: "card" as const, label: "Cartão", enabled: payments.allowManualCard },
  ];
  const enabledMethods = methodRows.filter((row) => row.enabled).map((row) => row.label);
  const noneEnabled = enabledMethods.length === 0;

  return (
    <div className="grid gap-6">
      <CheckboxGrid
        values={settings.payments}
        labels={{
          onlinePaymentsEnabled: "Pagamentos on-line ativados",
          allowManualCash: "Pagamentos em dinheiro",
          allowManualCheck: "Pagamentos em cheque",
          allowManualCard: "Pagamentos manuais com cartão",
          allowPartialPayments: "Pagamentos parciais",
          tipsEnabled: "Gorjetas",
        }}
        onChange={set}
      />

      <div
        role="status"
        aria-live="polite"
        className={`rounded-xl border p-4 ${noneEnabled ? "border-red/30 bg-red/5" : "border-border bg-surface-200"}`}
      >
        <p className="text-sm font-semibold text-fg">Métodos exibidos ao cliente</p>
        <p className="mt-1 text-sm text-fg-muted">
          {noneEnabled
            ? "Nenhum método de pagamento está ativado para os clientes. Ative pagamentos on-line ou pelo menos um método manual para que as faturas possam ser quitadas."
            : `Os clientes podem pagar por ${enabledMethods.join(", ")}.`}
        </p>
        <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {methodRows.map((row) => (
            <li key={row.id} className="flex items-center justify-between rounded-lg border border-border bg-surface-300 px-3 py-2 text-sm">
              <span className="text-fg">{row.label}</span>
              <span className={`text-xs font-medium ${row.enabled ? "text-green" : "text-fg-dim"}`}>
                {row.enabled ? "exibido" : "oculto"}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {!payments.allowPartialPayments && (
        <div role="alert" className="rounded-xl border border-yellow/40 bg-yellow/10 p-4">
          <p className="text-sm font-semibold text-fg">Pagamentos parciais desativados</p>
          <p className="mt-1 text-sm text-fg-muted">
            Os clientes precisam pagar o saldo total de uma vez. Se você cobra sinal ou aceita pagamentos parcelados, ative os pagamentos parciais.
          </p>
        </div>
      )}
    </div>
  );
}

function TaxesSection({ settings, updateSettings }: SettingsProps) {
  const taxes = settings.taxes;
  const profiles = taxes.taxProfiles ?? [];
  const discounts = taxes.discounts ?? [];
  const setTaxes = (next: typeof taxes) => updateSettings({ ...settings, taxes: next });

  const addProfile = () => {
    const id = `tp-${Math.random().toString(36).slice(2, 10)}`;
    setTaxes({
      ...taxes,
      taxProfiles: [
        ...profiles,
        { id, name: "Novo perfil de imposto", rateBps: 0, isDefault: profiles.length === 0 },
      ],
    });
  };
  const patchProfile = (id: string, patch: Partial<BusinessSettingsDTO["taxes"]["taxProfiles"][number]>) =>
    setTaxes({ ...taxes, taxProfiles: profiles.map((profile) => (profile.id === id ? { ...profile, ...patch } : profile)) });
  const removeProfile = (id: string) => {
    const remaining = profiles.filter((profile) => profile.id !== id);
    if (remaining.length > 0 && remaining.every((profile) => !profile.isDefault)) remaining[0] = { ...remaining[0], isDefault: true };
    setTaxes({ ...taxes, taxProfiles: remaining });
  };

  const addDiscount = () => {
    const id = `dc-${Math.random().toString(36).slice(2, 10)}`;
    setTaxes({ ...taxes, discounts: [...discounts, { id, name: "Novo desconto", type: "fixed", value: 0 }] });
  };
  const patchDiscount = (id: string, patch: Partial<BusinessSettingsDTO["taxes"]["discounts"][number]>) =>
    setTaxes({ ...taxes, discounts: discounts.map((discount) => (discount.id === id ? { ...discount, ...patch } : discount)) });
  const removeDiscount = (id: string) => setTaxes({ ...taxes, discounts: discounts.filter((discount) => discount.id !== id) });

  return (
    <div className="grid grid-cols-1 gap-6">
      <div className="flex flex-wrap items-center gap-4">
        <label className="flex items-center gap-2 text-sm text-fg-muted">
          <input checked={taxes.taxEnabled} onChange={(event) => setTaxes({ ...taxes, taxEnabled: event.target.checked })} type="checkbox" />
          Ativar impostos
        </label>
        <label className="flex items-center gap-2 text-sm text-fg-muted">
          <input checked={taxes.discountsEnabled} onChange={(event) => setTaxes({ ...taxes, discountsEnabled: event.target.checked })} type="checkbox" />
          Ativar descontos
        </label>
      </div>

      <section className="rounded-xl border border-border bg-surface-100 p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-fg">Perfis de imposto</h3>
            <p className="text-xs text-fg-muted">Alíquotas nomeadas aplicadas a orçamentos e faturas. O perfil padrão é usado quando nenhum é selecionado.</p>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={addProfile}>Adicionar perfil</Button>
        </div>
        {profiles.length === 0 ? (
          <p className="text-xs text-fg-muted">Ainda não há perfis — adicione um para cobrar imposto. O campo antigo de alíquota única abaixo continua valendo quando não há perfil.</p>
        ) : (
          <div className="grid gap-2">
            {profiles.map((profile) => (
              <div key={profile.id} className="grid grid-cols-[auto_1fr_auto_auto] items-end gap-3 rounded-lg bg-surface-200 p-3">
                <label className="flex items-center gap-1.5 pb-2 text-xs text-fg-muted" title="Usar como perfil padrão">
                  <input
                    type="radio"
                    name="default-tax-profile"
                    checked={profile.isDefault}
                    onChange={() => setTaxes({ ...taxes, taxProfiles: profiles.map((p) => ({ ...p, isDefault: p.id === profile.id })) })}
                  />
                  Padrão
                </label>
                <TextField label="Nome" value={profile.name} onChange={(value) => patchProfile(profile.id, { name: value })} />
                <NumberField label="Alíquota %" value={Math.round((profile.rateBps / 100) * 100) / 100} onChange={(value) => patchProfile(profile.id, { rateBps: Math.max(0, Math.min(10_000, Math.round(value * 100))) })} />
                <Button type="button" size="sm" variant="danger" onClick={() => removeProfile(profile.id)}>Remover</Button>
              </div>
            ))}
          </div>
        )}
        <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2">
          <TextField label="Rótulo de imposto alternativo" value={taxes.taxLabel} onChange={(value) => setTaxes({ ...taxes, taxLabel: value })} />
          <NumberField label="Alíquota alternativa (pontos-base)" value={taxes.defaultTaxRateBps} onChange={(value) => setTaxes({ ...taxes, defaultTaxRateBps: Math.max(0, Math.min(10_000, Math.round(value))) })} />
        </div>
      </section>

      <section className="rounded-xl border border-border bg-surface-100 p-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-fg">Descontos salvos</h3>
            <p className="text-xs text-fg-muted">Descontos fixos ou percentuais reutilizáveis, selecionáveis em orçamentos e faturas.</p>
          </div>
          <Button type="button" size="sm" variant="secondary" onClick={addDiscount}>Adicionar desconto</Button>
        </div>
        {discounts.length === 0 ? (
          <p className="text-xs text-fg-muted">Ainda não há descontos salvos — adicione um para oferecê-lo nos editores de orçamento e fatura.</p>
        ) : (
          <div className="grid gap-2">
            {discounts.map((discount) => (
              <div key={discount.id} className="grid grid-cols-[1fr_auto_auto_auto] items-end gap-3 rounded-lg bg-surface-200 p-3">
                <TextField label="Nome" value={discount.name} onChange={(value) => patchDiscount(discount.id, { name: value })} />
                <SelectField label="Tipo" value={discount.type} onChange={(value) => patchDiscount(discount.id, { type: value as "fixed" | "percent", value: 0 })}>
                  <option value="fixed">Valor fixo</option>
                  <option value="percent">Percentual de desconto</option>
                </SelectField>
                {discount.type === "fixed" ? (
                  <NumberField label="Valor (R$)" value={Math.round(discount.value) / 100} onChange={(value) => patchDiscount(discount.id, { value: Math.max(0, Math.round(value * 100)) })} />
                ) : (
                  <NumberField label="Percentual %" value={Math.round(discount.value) / 100} onChange={(value) => patchDiscount(discount.id, { value: Math.max(0, Math.min(10_000, Math.round(value * 100))) })} />
                )}
                <Button type="button" size="sm" variant="danger" onClick={() => removeDiscount(discount.id)}>Remover</Button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function NumberingSection({ settings, updateSettings }: SettingsProps) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <TextField label="Prefixo da fatura" value={settings.numbering.invoicePrefix} onChange={(value) => updateSettings({ ...settings, numbering: { ...settings.numbering, invoicePrefix: value } })} />
      <NumberField label="Próximo número da fatura" value={settings.numbering.invoiceNextNumber} onChange={(value) => updateSettings({ ...settings, numbering: { ...settings.numbering, invoiceNextNumber: value } })} />
      <TextField label="Prefixo do orçamento" value={settings.numbering.estimatePrefix} onChange={(value) => updateSettings({ ...settings, numbering: { ...settings.numbering, estimatePrefix: value } })} />
      <NumberField label="Próximo número do orçamento" value={settings.numbering.estimateNextNumber} onChange={(value) => updateSettings({ ...settings, numbering: { ...settings.numbering, estimateNextNumber: value } })} />
    </div>
  );
}

function PortalSection({ settings, updateSettings }: SettingsProps) {
  const set = (key: keyof BusinessSettingsDTO["portal"], value: boolean) =>
    updateSettings({ ...settings, portal: { ...settings.portal, [key]: value } });
  return (
    <CheckboxGrid
      values={settings.portal}
      labels={{
        enabled: "Portal do cliente ativado",
        showSponsorSlot: "Exibir espaço de patrocínio quando permitido",
        allowEstimateApproval: "Permitir aprovação de orçamento",
        allowInvoicePayment: "Permitir pagamento de fatura",
        allowServiceHistory: "Exibir histórico de serviços",
      }}
      onChange={set}
    />
  );
}

const ROLE_SUMMARY: { role: string; label: string; description: string }[] = [
  { role: "owner", label: "Proprietário", description: "Acesso total: configurações, equipe, finanças e todos os fluxos de trabalho." },
  { role: "dispatcher", label: "Despachante", description: "Cuida da agenda, do quadro de despacho, dos serviços e dos registros de clientes." },
  { role: "technician", label: "Técnico", description: "Vê e conclui os serviços atribuídos a ele." },
];

/** Pulls { error, hint } out of an ApiError body for inline display. */
function teamErrorMessage(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err);
  const colon = message.indexOf(": ");
  const body = colon >= 0 ? message.slice(colon + 2) : message;
  try {
    const parsed = JSON.parse(body) as { error?: string; hint?: string };
    return parsed.error ? (parsed.hint ? `${parsed.error} ${parsed.hint}` : parsed.error) : message;
  } catch {
    return body || message;
  }
}

function TeamTab() {
  const [users, setUsers] = useState<User[]>([]);
  const [me, setMe] = useState<{ id: string; role: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.users(), api.me()])
      .then(([rows, self]) => {
        if (cancelled) return;
        setUsers(rows);
        setMe(self);
      })
      .catch(() => { if (!cancelled) setError("Não foi possível carregar a equipe."); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const isOwner = me?.role === "owner";
  const activeOwners = users.filter((u) => u.role === "owner");
  const isLastOwner = (u: User) => u.role === "owner" && activeOwners.length === 1;

  const roleDisabledReason = (u: User) => {
    if (u.id === me?.id) return "Você não pode alterar seu próprio papel. Peça a outro proprietário.";
    if (isLastOwner(u)) return "O último proprietário não pode ser rebaixado. Promova outro membro da equipe primeiro.";
    return undefined;
  };
  const deleteDisabledReason = (u: User) => {
    if (u.id === me?.id) return "Você não pode remover sua própria conta. Outro proprietário precisa fazer isso.";
    if (isLastOwner(u)) return "O último proprietário não pode ser removido. Promova outro membro da equipe primeiro.";
    return undefined;
  };

  const handleRoleChange = async (id: string, role: string) => {
    setSavingId(id);
    setNotice(null);
    setError(null);
    try {
      await api.patchUser(id, { role });
      setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, role } : u)));
    } catch (err) {
      setError(teamErrorMessage(err));
    } finally {
      setSavingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setConfirmDelete(null);
    setNotice(null);
    setError(null);
    try {
      await api.deleteUser(id);
      setUsers((prev) => prev.filter((u) => u.id !== id));
    } catch (err) {
      setError(teamErrorMessage(err));
    }
  };

  if (loading) return <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-14 rounded-xl" />)}</div>;
  if (error && users.length === 0) return <Card className="border-red/30 bg-red/5"><CardContent className="p-4"><p className="text-sm text-red">{error}</p></CardContent></Card>;

  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle>Papéis e permissões</CardTitle>
          <p className="text-sm text-fg-muted">Somente proprietários podem alterar papéis ou remover membros da equipe. O último proprietário nunca pode ser rebaixado ou removido, e você não pode alterar seu próprio papel.</p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {ROLE_SUMMARY.map((role) => (
            <div key={role.role} className="rounded-lg border border-border bg-surface-200 p-3">
              <p className="text-sm font-semibold text-fg">{role.label}</p>
              <p className="mt-1 text-xs text-fg-muted">{role.description}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow><TableHead>Nome</TableHead><TableHead>E-mail</TableHead><TableHead>Papel</TableHead><TableHead className="w-24">Ações</TableHead></TableRow>
          </TableHeader>
          <TableBody>
            {users.map((u) => {
              const roleReason = roleDisabledReason(u);
              const deleteReason = deleteDisabledReason(u);
              const isSelf = u.id === me?.id;
              return (
                <TableRow key={u.id}>
                  <TableCell className="font-medium text-fg">
                    {u.name}
                    {isSelf ? <span className="ml-2 rounded-full bg-accent/15 px-2 py-0.5 text-xs font-medium text-accent">Você</span> : null}
                  </TableCell>
                  <TableCell className="text-fg-muted">{u.email}</TableCell>
                  <TableCell>
                    <select
                      value={u.role}
                      onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      disabled={savingId === u.id || Boolean(roleReason)}
                      title={roleReason}
                      aria-label={`Papel de ${u.name}`}
                      className="h-8 rounded-md border border-border bg-surface-300 px-2 text-xs text-fg disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      <option value="owner">Proprietário</option>
                      <option value="dispatcher">Despachante</option>
                      <option value="technician">Técnico</option>
                    </select>
                    {roleReason ? <p className="mt-1 max-w-56 text-xs text-fg-dim">{roleReason}</p> : null}
                  </TableCell>
                  <TableCell>
                    {confirmDelete === u.id ? (
                      <div className="flex gap-2">
                        <button onClick={() => handleDelete(u.id)} className="border-none bg-transparent text-xs text-red">Confirmar</button>
                        <button onClick={() => setConfirmDelete(null)} className="border-none bg-transparent text-xs text-fg-muted">Cancelar</button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setConfirmDelete(u.id)}
                        disabled={Boolean(deleteReason)}
                        title={deleteReason}
                        className="border-none bg-transparent text-xs text-fg-muted hover:text-red disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        Excluir
                      </button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      {(notice || error) && (
        <p aria-live="polite" role={error ? "alert" : "status"} className={`text-sm ${error ? "text-red" : "text-green"}`}>{error ?? notice}</p>
      )}
    </div>
  );
}

interface SettingsProps {
  settings: BusinessSettingsDTO;
  updateSettings: (settings: BusinessSettingsDTO) => void;
}

function SettingsPreview({ form, tab }: { form: OrgSettingsDTO; tab: Exclude<Tab, "team"> }) {
  if (tab === "invoice" || tab === "estimate") {
    const invoiceHtml = invoiceDocumentHtml({
      invoice: {
        number: `${form.businessSettings.numbering.invoicePrefix}-${form.businessSettings.numbering.invoiceNextNumber}`,
        status: "sent",
        total: 42_700,
        dueAt: new Date(Date.now() + form.businessSettings.invoice.netDays * 86_400_000).toISOString(),
        createdAt: new Date().toISOString(),
        payments: [{ amount: 10_000 }],
      },
      customer: { name: "Taylor Morgan", email: "taylor@example.test", phone: "(515) 555-0142" },
      job: { title: "Refrigerator cooling repair", description: "Replaced the failed evaporator fan and confirmed normal cabinet temperature." },
      lineItems: [
        { description: "Diagnostic visit", quantity: 1, unitPrice: 12_900 },
        { description: "Evaporator fan motor", quantity: 1, unitPrice: 21_900 },
        { description: "Installation labor", quantity: 1, unitPrice: 7_900 },
      ],
      org: form,
    });
    const optionLabels = form.businessSettings.estimate.optionLabels;
    const estimateOptions = [
      { id: "good", label: optionLabels[0] || "Good", lineItems: [{ description: "Repair failed fan motor", quantity: 1, unitPrice: 34_800 }] },
      { id: "better", label: optionLabels[1] || "Better", lineItems: [{ description: "Fan motor repair plus maintenance", quantity: 1, unitPrice: 42_700 }] },
      { id: "best", label: optionLabels[2] || "Best", lineItems: [{ description: "Premium repair with extended coverage", quantity: 1, unitPrice: 58_900 }] },
    ];
    const estimateBase = {
      id: "settings-preview-estimate",
      number: `${form.businessSettings.numbering.estimatePrefix}-${form.businessSettings.numbering.estimateNextNumber}`,
      total: estimateOptions[0].lineItems[0].unitPrice,
      accepted: false,
      status: "sent",
      expiresAt: new Date(Date.now() + form.businessSettings.estimate.expirationDays * 86_400_000).toISOString(),
      createdAt: new Date().toISOString(),
      options: estimateOptions,
    };
    const estimateVariants = estimateOptions.map((option) => ({
      id: option.id,
      label: option.label,
      html: estimateDocumentHtml({
        estimate: { ...estimateBase, selectedOptionId: option.id },
        customer: { name: "Taylor Morgan", email: "taylor@example.test", phone: "(515) 555-0142" },
        job: { title: "Refrigerator cooling repair", description: "Choose the repair scope that fits the customer’s needs." },
        lineItems: estimateOptions[0].lineItems,
        org: form,
      }),
    }));
    const documents: DocumentPreviewItem[] = [
      { id: "invoice", label: "Fatura", html: invoiceHtml },
      { id: "estimate", label: "Orçamento", html: estimateVariants[0].html, variants: estimateVariants },
    ];
    return <DocumentPreviewWorkbench documents={documents} initialDocumentId={tab} compact fileName={`${tab}-preview.html`} />;
  }

  const DUE_TERM_LABELS: Record<BusinessSettingsDTO["invoice"]["dueTerm"], string> = {
    on_receipt: "no recebimento",
    work_start: "no início do trabalho",
    work_completion: "na conclusão",
    net_days: "em dias",
  };
  const APPROVAL_MODE_LABELS: Record<BusinessSettingsDTO["estimate"]["approvalMode"], string> = {
    single_option: "opção única",
    multiple_options: "múltiplas opções",
  };
  const workDays = WORK_DAYS.filter(([value]) => form.businessSettings.businessHours.workDays.includes(value)).map(([, label]) => label).join(", ");
  return (
    <Card>
      <CardHeader><CardTitle>{tab === "hours" || tab === "areas" ? "Resumo das operações" : "Pré-visualização para o cliente"}</CardTitle></CardHeader>
      <CardContent>
        <div className="rounded-2xl border border-border bg-surface-200 p-5">
          <div className="flex items-center gap-3 border-b border-border pb-4">
            <div className="h-10 w-10 rounded-xl" style={{ background: form.brandColor }} />
            <div>
              <p className="text-sm font-bold text-fg">{form.name}</p>
              <p className="text-xs text-fg-muted">{form.publicPhone || "Sem telefone"} · {form.publicEmail || "Sem e-mail"}</p>
            </div>
          </div>
          {tab === "hours" ? (
            <div className="mt-4 grid gap-2 text-sm text-fg-muted">
              <p><strong className="text-fg">Dias de trabalho:</strong> {workDays || "Nenhum selecionado"}</p>
              <p><strong className="text-fg">Horário:</strong> {form.businessSettings.businessHours.startTime}–{form.businessSettings.businessHours.endTime}</p>
              <p><strong className="text-fg">Fuso horário:</strong> {form.businessSettings.businessHours.timezone}</p>
            </div>
          ) : tab === "areas" ? (
            <div className="mt-4 text-sm text-fg-muted">
              <p><strong className="text-fg">{form.businessSettings.serviceAreas.length}</strong> áreas de atendimento configuradas</p>
              <p className="mt-2 break-words">{form.businessSettings.serviceAreas.join(", ") || "Nenhuma área de atendimento adicionada ainda."}</p>
            </div>
          ) : tab === "payments" ? (
            <div className="mt-4 grid gap-2 text-sm text-fg-muted">
              <p><strong className="text-fg">Pagamentos on-line:</strong> {form.businessSettings.payments.onlinePaymentsEnabled ? "ativado" : "desativado"}</p>
              <p><strong className="text-fg">Métodos manuais:</strong> {[
                form.businessSettings.payments.allowManualCash ? "Dinheiro" : null,
                form.businessSettings.payments.allowManualCheck ? "Cheque" : null,
                form.businessSettings.payments.allowManualCard ? "Cartão" : null,
              ].filter(Boolean).join(", ") || "nenhum ativado"}</p>
              <p><strong className="text-fg">Pagamentos parciais:</strong> {form.businessSettings.payments.allowPartialPayments ? "permitidos" : "bloqueados — pagamento integral obrigatório"}</p>
              <p><strong className="text-fg">Gorjetas:</strong> {form.businessSettings.payments.tipsEnabled ? "ativado" : "desativado"}</p>
            </div>
          ) : (
            <div className="mt-4 grid gap-2 text-xs text-fg-muted">
              <p>Condições da fatura: {form.businessSettings.invoice.dueTerm === "net_days" ? `em ${form.businessSettings.invoice.netDays} dias` : DUE_TERM_LABELS[form.businessSettings.invoice.dueTerm]}</p>
              <p>Número da fatura: {form.businessSettings.numbering.invoicePrefix}-{form.businessSettings.numbering.invoiceNextNumber}</p>
              <p>Orçamento: expira em {form.businessSettings.estimate.expirationDays} dias · {APPROVAL_MODE_LABELS[form.businessSettings.estimate.approvalMode]}</p>
              <p>Pagamentos: {form.businessSettings.payments.onlinePaymentsEnabled ? "on-line ativado" : "somente manual"} · parcial {form.businessSettings.payments.allowPartialPayments ? "permitido" : "bloqueado"}</p>
              <p>Imposto: {form.businessSettings.taxes.taxEnabled ? `${form.businessSettings.taxes.taxLabel} ${form.businessSettings.taxes.defaultTaxRateBps / 100}%` : "desativado"}</p>
              <p>Portal: {form.businessSettings.portal.enabled ? "ativado" : "desativado"} · espaço de patrocínio {form.businessSettings.portal.showSponsorSlot ? "permitido" : "oculto"}</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  );
}

function TextField({ label, value, onChange, placeholder, ...inputProps }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
} & Pick<React.InputHTMLAttributes<HTMLInputElement>, "name" | "type" | "autoComplete">) {
  return (
    <label className="grid gap-1.5 text-sm text-fg-muted">
      {label}
      <Input {...inputProps} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </label>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (value: number) => void }) {
  return (
    <label className="grid gap-1.5 text-sm text-fg-muted">
      {label}
      <Input type="number" value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

function TextArea({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  return (
    <label className="grid gap-1.5 text-sm text-fg-muted md:col-span-2">
      {label}
      <textarea
        value={value}
        onChange={(event) => onChange(event.target.value)}
        rows={4}
        className="rounded-lg border border-border bg-surface-200 px-3 py-2 text-sm text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50"
      />
    </label>
  );
}

function SelectField({ label, value, onChange, children }: { label: string; value: string; onChange: (value: string) => void; children: React.ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm text-fg-muted">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)} className="h-10 rounded-lg border border-border bg-surface-200 px-3 text-sm text-fg">
        {children}
      </select>
    </label>
  );
}

function CheckboxGrid<T extends object>({ values, labels, onChange }: { values: T; labels: { [K in keyof T]: string }; onChange: (key: keyof T, value: boolean) => void }) {
  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {(Object.keys(labels) as (keyof T)[]).map((key) => (
        <label key={String(key)} className="flex items-center gap-2 rounded-lg border border-border bg-surface-200 p-3 text-sm text-fg-muted">
          <input type="checkbox" checked={Boolean(values[key])} onChange={(event) => onChange(key, event.target.checked)} />
          {labels[key]}
        </label>
      ))}
    </div>
  );
}

function VisibilityGroup<T extends object>({ title, values, labels, onChange }: { title: string; values: T; labels: { [K in keyof T]: string }; onChange: (values: T) => void }) {
  return (
    <div className="md:col-span-2">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-fg-dim">{title}</p>
      <CheckboxGrid values={values} labels={labels} onChange={(key, value) => onChange({ ...values, [key]: value })} />
    </div>
  );
}

function splitCsv(value: string) {
  return value.split(",").map((item) => item.trim()).filter(Boolean);
}
