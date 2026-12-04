"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { CustomerDTO } from "@ofp/shared";
import {
  formatPhoneBr,
  validateDocument,
  type DocumentType,
} from "@ofp/shared";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DocumentField } from "@/components/document-field";

export function EditCustomerDialog({ customer }: { customer: CustomerDTO }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(customer.name);
  const [email, setEmail] = useState(customer.email ?? "");
  const [phone, setPhone] = useState(customer.phone ?? "");
  const [documentType, setDocumentType] = useState<DocumentType | "">(
    customer.documentType ?? "",
  );
  const [document, setDocument] = useState(customer.document ?? "");

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const documentError = validateDocument(documentType || null, document);
    if (documentError) {
      setError(documentError);
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await api.patchCustomer(customer.id, {
        name: name.trim(),
        email: email.trim() || null,
        phone: phone.trim() || null,
        documentType: documentType || null,
        document: document || null,
      });
      setOpen(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
        Editar cliente
      </Button>
      {open && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
          <button
            type="button"
            aria-label="Fechar editor de cliente"
            className="absolute inset-0 cursor-default"
            onClick={() => setOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-border bg-surface-100 p-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-fg">Editar cliente</h2>
                <p className="mt-1 text-sm text-fg-muted">Atualize o cadastro de contato usado em serviços, documentos e acompanhamentos.</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="text-fg-muted hover:text-fg">✕</button>
            </div>
            <form onSubmit={save} className="mt-5 space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-fg-muted">Nome</span>
                <Input value={name} onChange={(event) => setName(event.target.value)} required />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-fg-muted">E-mail</span>
                <Input type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-semibold text-fg-muted">Telefone</span>
                <Input
                  value={phone}
                  onChange={(event) => setPhone(formatPhoneBr(event.target.value))}
                  placeholder="(86) 99999-0000"
                />
              </label>
              <DocumentField
                documentType={documentType}
                document={document}
                onChange={(nextType, nextDocument) => {
                  setDocumentType(nextType);
                  setDocument(nextDocument);
                }}
                idPrefix="edit-customer"
              />
              {error && <p className="rounded-lg border border-red/30 bg-red/5 p-3 text-sm text-red">{error}</p>}
              <div className="flex justify-end gap-2">
                <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Cancelar</Button>
                <Button type="submit" disabled={saving || !name.trim()}>{saving ? "Salvando…" : "Salvar"}</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
