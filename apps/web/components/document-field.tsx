"use client";

import { useState } from "react";
import {
  formatDocument,
  onlyDigits,
  validateDocument,
  type DocumentType,
} from "@ofp/shared";
import { Input } from "@/components/ui/input";

const inputClass =
  "h-11 w-full rounded-lg border border-border bg-surface-200 px-3 text-sm text-fg placeholder:text-fg-dim focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50";

/**
 * Brazilian document field: PF/CPF or PJ/CNPJ selector with a masked input.
 * The parent stores the document as digits only; this component only formats
 * for display and shows the pt-BR validation message after blur.
 */
export function DocumentField({
  documentType,
  document,
  onChange,
  idPrefix,
  required = false,
}: {
  documentType: DocumentType | "";
  document: string;
  onChange: (documentType: DocumentType | "", documentDigits: string) => void;
  idPrefix: string;
  required?: boolean;
}) {
  const [touched, setTouched] = useState(false);
  const error = touched ? validateDocument(documentType || null, document) : null;
  const placeholder = documentType === "PJ" ? "11.222.333/0001-81" : "529.982.247-25";

  return (
    <div className="space-y-3">
      <div>
        <span className="mb-1.5 block text-xs font-semibold text-fg-muted">
          Tipo de documento{required ? " *" : ""}
        </span>
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-100 p-1" role="radiogroup" aria-label="Tipo de documento">
          {(
            [
              ["PF", "Pessoa física (CPF)"],
              ["PJ", "Pessoa jurídica (CNPJ)"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={documentType === value}
              onClick={() => onChange(value, "")}
              className={`rounded-lg px-3 py-2 text-sm font-semibold ${
                documentType === value ? "bg-accent text-white" : "text-fg-muted hover:text-fg"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div>
        <label
          htmlFor={`${idPrefix}-document`}
          className="mb-1.5 block text-xs font-semibold text-fg-muted"
        >
          {documentType === "PJ" ? "CNPJ" : "CPF"}
        </label>
        <Input
          id={`${idPrefix}-document`}
          inputMode="numeric"
          value={formatDocument(documentType || null, document)}
          onChange={(event) => {
            const digits = onlyDigits(event.target.value).slice(
              0,
              documentType === "PJ" ? 14 : 11,
            );
            onChange(documentType, digits);
          }}
          onBlur={() => setTouched(true)}
          placeholder={placeholder}
          maxLength={documentType === "PJ" ? 18 : 14}
          className={inputClass}
        />
        {error && (
          <p role="alert" className="mt-1.5 text-xs text-red">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
