// Durable PDF documents. Documents are rendered server-side from the same
// shared FieldDocumentData that powers the web preview, then stored immutably
// in the documents table (bytea) so emailed and downloaded artifacts never
// drift with later edits or rebranding. Regeneration is an explicit action.
import { createHash } from "node:crypto";
import PDFDocument from "pdfkit";
import { and, asc, eq, inArray, sql } from "drizzle-orm";
import {
  db,
  documents,
  invoices,
  invoiceLineItems,
  payments,
  estimates,
  estimateOptions,
  estimateOptionLineItems,
  jobs,
  customers,
  orgs,
} from "@ofp/db";
import { formatDocumentCents, invoiceDocumentData, estimateDocumentData, fieldDocumentTitle, fieldDocumentStatus } from "@ofp/shared";
import { mergeBusinessSettings } from "@ofp/shared";

export function documentSha256(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

export function documentFilename(kind: string, number: string): string {
  const safe = number.replace(/[^A-Za-z0-9._-]+/g, "-");
  return `${kind} ${safe}.pdf`;
}

const PAGE_HEIGHT = 792;
const MARGIN = 48;
const CONTENT_WIDTH = 612 - MARGIN * 2;

interface PdfContext {
  doc: PDFKit.PDFDocument;
  y: number;
  brandColor: string;
}

function ensureSpace(ctx: PdfContext, height: number) {
  if (ctx.y + height > PAGE_HEIGHT - MARGIN - 34) {
    ctx.doc.addPage();
    ctx.y = MARGIN;
  }
}

function drawHeader(ctx: PdfContext, data: import("@ofp/shared").FieldDocumentData) {
  const { doc, brandColor } = ctx;
  doc.rect(0, 0, 612, 6).fill(brandColor);
  ctx.y = MARGIN;
  const titleX = 394;
  const titleWidth = 170;
  const companyWidth = 330;
  doc.font("Helvetica-Bold").fontSize(15).fillColor(brandColor);
  const companyHeight = doc.heightOfString(data.branding.companyName, { width: companyWidth });
  doc.text(data.branding.companyName, MARGIN, ctx.y, { width: companyWidth });
  const contact = [data.branding.publicPhone, data.branding.publicEmail, data.branding.publicAddress]
    .filter((value): value is string => Boolean(value)).join("  ·  ");
  let leftBottom = MARGIN + companyHeight;
  if (contact) {
    doc.font("Helvetica").fontSize(8).fillColor("#647168");
    const height = doc.heightOfString(contact, { width: companyWidth });
    doc.text(contact, MARGIN, leftBottom + 6, { width: companyWidth });
    leftBottom += 6 + height;
  }
  doc.font("Helvetica-Bold").fontSize(7).fillColor(brandColor).text(fieldDocumentStatus(data.status).toUpperCase(), titleX, MARGIN + 2, { width: titleWidth, align: "right" });
  doc.font("Helvetica-Bold").fontSize(23).fillColor("#17201b").text(fieldDocumentTitle(data.kind), titleX, MARGIN + 14, { width: titleWidth, align: "right" });
  doc.font("Helvetica").fontSize(10).fillColor("#364139");
  const numberHeight = doc.heightOfString(`#${data.number}`, { width: titleWidth });
  doc.text(`#${data.number}`, titleX, MARGIN + 46, { width: titleWidth, align: "right" });
  ctx.y = Math.max(leftBottom, MARGIN + 46 + numberHeight) + 16;
  doc.moveTo(MARGIN, ctx.y).lineTo(612 - MARGIN, ctx.y).strokeColor("#ccd5ce").lineWidth(1).stroke();
  ctx.y += 18;
}

function boxHeight(ctx: PdfContext, lines: string[], width: number) {
  const { doc } = ctx;
  doc.font("Helvetica").fontSize(10);
  const first = doc.heightOfString(lines[0] ?? "", { width: width - 24 });
  doc.fontSize(8);
  const second = lines[1] ? doc.heightOfString(lines[1], { width: width - 24 }) + 5 : 0;
  return Math.max(62, 22 + first + second + 12);
}

function drawInfoBoxes(ctx: PdfContext, data: import("@ofp/shared").FieldDocumentData) {
  const boxWidth = (CONTENT_WIDTH - 14) / 2;
  const customer = [
    data.customerName,
    [data.customerEmail, data.customerPhone].filter((value): value is string => Boolean(value)).join(" · "),
  ];
  const jobLines = [
    data.jobTitle ?? fieldDocumentTitle(data.kind),
    `Emitido em ${data.issuedAt ?? "—"}${data.dueAt ? `  ·  Vencimento ${data.dueAt}` : ""}`,
  ];
  const height = Math.max(boxHeight(ctx, customer, boxWidth), boxHeight(ctx, jobLines, boxWidth));
  ensureSpace(ctx, height + 18);
  drawBox(ctx, MARGIN, "CLIENTE", customer, height);
  drawBox(ctx, MARGIN + boxWidth + 14, "SERVIÇO", jobLines, height);
  ctx.y += height + 18;
}

function drawBox(ctx: PdfContext, x: number, label: string, lines: string[], height: number) {
  const { doc } = ctx;
  const boxWidth = (CONTENT_WIDTH - 14) / 2;
  const width = boxWidth - 24;
  doc.roundedRect(x, ctx.y, boxWidth, height, 6).lineWidth(1).strokeColor("#dfe5e0").stroke();
  doc.font("Helvetica-Bold").fontSize(7).fillColor("#6b776f").text(label, x + 12, ctx.y + 10, { width });
  doc.font("Helvetica").fontSize(10).fillColor("#17201b");
  const first = doc.heightOfString(lines[0] ?? "", { width });
  doc.text(lines[0] ?? "", x + 12, ctx.y + 22, { width });
  if (lines[1]) doc.fontSize(8).fillColor("#647168").text(lines[1], x + 12, ctx.y + 22 + first + 5, { width });
}

function drawLineItemsTable(ctx: PdfContext, items: { description: string; quantity: number; unitPriceCents: number }[], showPrices: boolean) {
  const { doc } = ctx;
  const columns = [
    { x: MARGIN, width: 250, align: "left" as const },
    { x: 306, width: 38, align: "right" as const },
    { x: 354, width: 100, align: "right" as const },
    { x: 464, width: 100, align: "right" as const },
  ];
  function header() {
    doc.font("Helvetica-Bold").fontSize(7).fillColor("#6b776f");
    ["DESCRIÇÃO", "QTD.", "UNITÁRIO", "TOTAL"].forEach((label, index) => {
      if (!showPrices && index > 1) return;
      const col = columns[index];
      doc.text(label, col.x, ctx.y + 4, { width: col.width, align: col.align });
    });
    ctx.y += 22;
    doc.moveTo(MARGIN, ctx.y).lineTo(612 - MARGIN, ctx.y).strokeColor("#ccd5ce").lineWidth(1).stroke();
  }
  ensureSpace(ctx, 44);
  header();
  for (const item of items) {
    const values = [item.description, String(item.quantity), formatDocumentCents(item.unitPriceCents), formatDocumentCents(item.quantity * item.unitPriceCents)];
    const visible = showPrices ? values : values.slice(0, 2);
    doc.font("Helvetica").fontSize(9.5).fillColor("#17201b");
    const rowHeight = Math.max(22, ...visible.map((value, i) => doc.heightOfString(value, { width: columns[i].width }) + 14));
    if (ctx.y + rowHeight > PAGE_HEIGHT - MARGIN - 34) {
      doc.addPage();
      ctx.y = MARGIN;
      header();
      doc.font("Helvetica").fontSize(9.5).fillColor("#17201b");
    }
    visible.forEach((value, i) => {
      const col = columns[i];
      doc.text(value, col.x, ctx.y + 6, { width: col.width, align: col.align });
    });
    ctx.y += rowHeight;
  }
  ctx.y += 8;
}

function drawTotals(ctx: PdfContext, totals: { subtotalCents: number; paidCents: number; balanceCents: number }, show: { payments: boolean; balance: boolean }, pricing?: import("@ofp/shared").DocumentPricing) {
  const { doc } = ctx;
  const labelX = 300;
  const labelWidth = 128;
  const valueX = 440;
  const valueWidth = 124;
  const rows: Array<[string, string, boolean]> = [
    ["Subtotal", formatDocumentCents(totals.subtotalCents), false],
  ];
  if (pricing) {
    if (pricing.discountCents > 0) rows.push([pricing.discountLabel || "Desconto", `-${formatDocumentCents(pricing.discountCents)}`, false]);
    if (pricing.taxCents > 0 || pricing.taxLabel) rows.push([pricing.taxLabel || "Imposto", formatDocumentCents(pricing.taxCents), false]);
  }
  rows.push(["Total", formatDocumentCents(pricing?.totalCents ?? totals.subtotalCents), true]);
  if (show.payments) rows.push(["Pago", formatDocumentCents(totals.paidCents), false]);
  if (show.balance) rows.push(["Saldo", formatDocumentCents(totals.balanceCents), true]);
  for (const [label, value, strong] of rows) {
    doc.font(strong ? "Helvetica-Bold" : "Helvetica").fontSize(strong ? 13 : 9.5).fillColor("#17201b");
    const labelHeight = doc.heightOfString(label, { width: labelWidth });
    doc.font("Helvetica-Bold");
    const valueHeight = doc.heightOfString(value, { width: valueWidth });
    const height = Math.max(22, labelHeight + 8, valueHeight + 8);
    ensureSpace(ctx, height);
    doc.font(strong ? "Helvetica-Bold" : "Helvetica").text(label, labelX, ctx.y, { width: labelWidth, align: "right" });
    doc.font("Helvetica-Bold").text(value, valueX, ctx.y, { width: valueWidth, align: "right" });
    ctx.y += height;
  }
  ctx.y += 6;
}

function drawNotes(ctx: PdfContext, notes: string) {
  const { doc, brandColor } = ctx;
  doc.font("Helvetica").fontSize(9);
  const height = doc.heightOfString(notes, { width: CONTENT_WIDTH - 12 });
  ensureSpace(ctx, Math.min(height + 14, PAGE_HEIGHT - MARGIN * 2 - 34));
  doc.rect(MARGIN, ctx.y, 3, height).fill(brandColor);
  doc.font("Helvetica").fontSize(9).fillColor("#4f5d54").text(notes, MARGIN + 12, ctx.y, { width: CONTENT_WIDTH - 12 });
  ctx.y += height + 14;
}

function drawFooter(ctx: PdfContext, data: import("@ofp/shared").FieldDocumentData) {
  const { doc } = ctx;
  doc.moveTo(MARGIN, PAGE_HEIGHT - MARGIN - 24).lineTo(612 - MARGIN, PAGE_HEIGHT - MARGIN - 24).strokeColor("#dfe5e0").lineWidth(1).stroke();
  doc.font("Helvetica").fontSize(8).fillColor("#6b776f");
  doc.text(data.branding.footerText ?? "Documento de serviço", MARGIN, PAGE_HEIGHT - MARGIN - 18, { width: 340 });
  const attribution = data.branding.removeOpenFieldProAttribution ? "" : "Baseado em OpenFieldPro";
  if (attribution) {
    doc.font("Helvetica-Bold").fontSize(8).fillColor("#364139").text(attribution, 400, PAGE_HEIGHT - MARGIN - 18, { width: 164, align: "right" });
  }
}

export function renderFieldDocumentPdf(data: import("@ofp/shared").FieldDocumentData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: "LETTER",
      margin: MARGIN,
      info: {
        Title: `${fieldDocumentTitle(data.kind)} ${data.number}`,
        Author: data.branding.companyName,
        Producer: "OpenFieldPro",
        // Fixed timestamps keep generated bytes reproducible across runs.
        CreationDate: new Date(0),
        ModDate: new Date(0),
      },
    });
    const chunks: Buffer[] = [];
    doc.on("data", (chunk: Buffer) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    const ctx: PdfContext = { doc, y: 0, brandColor: data.branding.brandColor ?? "#22C55E" };
    const presentation = data.presentation ?? {};
    const showPrices = presentation.showLineItemPrices ?? true;

    drawHeader(ctx, data);
    drawInfoBoxes(ctx, data);

    if (data.options?.length) {
      for (const option of data.options) {
        const optionTotal = option.pricing?.totalCents ?? option.lineItems.reduce((sum, item) => sum + item.quantity * item.unitPriceCents, 0);
        ensureSpace(ctx, 40);
        doc.font("Helvetica-Bold").fontSize(12).fillColor("#17201b").text(option.label, MARGIN, ctx.y, { width: 300 });
        if (option.selected) {
          doc.font("Helvetica-Bold").fontSize(7).fillColor("#ffffff");
          doc.roundedRect(430, ctx.y - 1, 80, 14, 7).fill(ctx.brandColor);
          doc.text(data.status === "approved" ? "APROVADO" : "SELECIONADO", 440, ctx.y + 1, { width: 60, align: "center" });
        }
        ctx.y += Math.max(22, doc.font("Helvetica-Bold").fontSize(12).heightOfString(option.label, { width: 300 }) + 8);
        drawLineItemsTable(ctx, option.lineItems, showPrices);
        ensureSpace(ctx, 28);
        doc.font("Helvetica-Bold").fontSize(10).fillColor("#17201b");
        doc.text(`Total da opção  ${formatDocumentCents(optionTotal)}`, 380, ctx.y, { width: 184, align: "right" });
        ctx.y += 22;
      }
    } else {
      drawLineItemsTable(ctx, data.lineItems, showPrices);
      const totals = data.lineItems.reduce(
        (acc, item) => ({ ...acc, subtotalCents: acc.subtotalCents + item.quantity * item.unitPriceCents }),
        { subtotalCents: 0, paidCents: data.paymentsCents ?? 0, balanceCents: 0 },
      );
      totals.subtotalCents = data.pricing?.subtotalCents ?? totals.subtotalCents;
      totals.balanceCents = Math.max(0, (data.pricing?.totalCents ?? totals.subtotalCents) - totals.paidCents);
      drawTotals(ctx, totals, { payments: presentation.showPayments ?? true, balance: presentation.showBalance ?? true }, data.pricing);
    }

    if (data.notes) drawNotes(ctx, data.notes);
    drawFooter(ctx, data);
    doc.end();
  });
}

// ── DB-backed store ──

export type DocumentKind = "invoice" | "estimate";

export interface StoredDocument {
  id: string;
  kind: DocumentKind;
  documentId: string;
  filename: string;
  mime: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

export function documentView(row: typeof documents.$inferSelect): StoredDocument {
  return {
    id: row.id,
    kind: row.kind as DocumentKind,
    documentId: row.documentId,
    filename: row.filename,
    mime: row.mime,
    sizeBytes: row.sizeBytes,
    sha256: row.sha256,
    createdAt: row.createdAt.toISOString(),
  };
}

async function customerForJob(orgId: string, jobId: string) {
  const [job] = await db.select().from(jobs).where(and(eq(jobs.orgId, orgId), eq(jobs.id, jobId)));
  if (!job) return null;
  const [customer] = await db
    .select()
    .from(customers)
    .where(and(eq(customers.orgId, orgId), eq(customers.id, job.customerId)));
  return customer ?? null;
}

async function orgContext(orgId: string) {
  const [org] = await db.select().from(orgs).where(eq(orgs.id, orgId));
  if (!org) return null;
  return {
    name: org.name,
    businessSettings: mergeBusinessSettings(org.businessSettings),
  };
}

async function storePdf(orgId: string, kind: DocumentKind, documentId: string, filename: string, buffer: Buffer, replace = false) {
  const sha256 = documentSha256(buffer);
  const insert = db
    .insert(documents)
    .values({
      orgId,
      kind,
      documentId,
      filename,
      mime: "application/pdf",
      sizeBytes: buffer.length,
      sha256,
      data: buffer,
    });
  const target = [documents.orgId, documents.kind, documents.documentId];
  const [row] = await (replace
    ? insert.onConflictDoUpdate({ target, set: { filename, sizeBytes: buffer.length, sha256, data: buffer, updatedAt: new Date(), version: sql`${documents.version} + 1` } }).returning()
    : insert.onConflictDoNothing({ target }).returning());
  if (row) return { row, created: true };
  const [existing] = await db
    .select()
    .from(documents)
    .where(and(eq(documents.orgId, orgId), eq(documents.kind, kind), eq(documents.documentId, documentId)));
  return { row: existing, created: false };
}

async function loadStored(orgId: string, kind: DocumentKind, documentId: string) {
  const [row] = await db
    .select()
    .from(documents)
    .where(and(eq(documents.orgId, orgId), eq(documents.kind, kind), eq(documents.documentId, documentId)));
  return row ?? null;
}

/**
 * Returns the stored PDF for an invoice, generating and storing it on first
 * request. Once stored, the artifact is immutable until regenerate.
 */
export async function ensureInvoiceDocument(orgId: string, invoiceId: string, replace = false): Promise<{ row: typeof documents.$inferSelect; buffer: Buffer; created: boolean } | { error: string; statusCode: number }> {
  const [invoice] = await db
    .select()
    .from(invoices)
    .where(and(eq(invoices.orgId, orgId), eq(invoices.id, invoiceId)));
  if (!invoice) return { error: "invoice not found", statusCode: 404 };

  const existing = await loadStored(orgId, "invoice", invoiceId);
  if (existing && !replace) return { row: existing, buffer: existing.data, created: false };

  const [customer, job, org] = await Promise.all([
    customerForJob(orgId, invoice.jobId),
    db.select().from(jobs).where(and(eq(jobs.orgId, orgId), eq(jobs.id, invoice.jobId))).then((rows) => rows[0] ?? null),
    orgContext(orgId),
  ]);
  const items = await db
    .select()
    .from(invoiceLineItems)
    .where(and(eq(invoiceLineItems.orgId, orgId), eq(invoiceLineItems.invoiceId, invoiceId)))
    .orderBy(asc(invoiceLineItems.position), asc(invoiceLineItems.createdAt));
  const paidRows = await db
    .select({ amount: payments.amount })
    .from(payments)
    .where(and(eq(payments.orgId, orgId), eq(payments.invoiceId, invoiceId)));

  const data = invoiceDocumentData({
    invoice: { ...invoice, payments: paidRows },
    customer,
    job,
    lineItems: items,
    org,
  });
  const buffer = await renderFieldDocumentPdf(data);
  const filename = documentFilename("Fatura", invoice.number);
  const { row, created } = await storePdf(orgId, "invoice", invoiceId, filename, buffer, replace);
  return { row, buffer: row.data, created: created && !existing };
}

/** Returns the stored PDF for an estimate, generating and storing on first request. */
export async function ensureEstimateDocument(orgId: string, estimateId: string, replace = false): Promise<{ row: typeof documents.$inferSelect; buffer: Buffer; created: boolean } | { error: string; statusCode: number }> {
  const [estimate] = await db
    .select()
    .from(estimates)
    .where(and(eq(estimates.orgId, orgId), eq(estimates.id, estimateId)));
  if (!estimate) return { error: "estimate not found", statusCode: 404 };

  const existing = await loadStored(orgId, "estimate", estimateId);
  if (existing && !replace) return { row: existing, buffer: existing.data, created: false };

  const [customer, job, org] = await Promise.all([
    customerForJob(orgId, estimate.jobId),
    db.select().from(jobs).where(and(eq(jobs.orgId, orgId), eq(jobs.id, estimate.jobId))).then((rows) => rows[0] ?? null),
    orgContext(orgId),
  ]);
  const options = await db
    .select()
    .from(estimateOptions)
    .where(and(eq(estimateOptions.orgId, orgId), eq(estimateOptions.estimateId, estimateId)))
    .orderBy(asc(estimateOptions.position));
  const optionIds = options.map((option) => option.id);
  const optionLines = optionIds.length
    ? await db
        .select()
        .from(estimateOptionLineItems)
        .where(and(eq(estimateOptionLineItems.orgId, orgId), inArray(estimateOptionLineItems.optionId, optionIds)))
        .orderBy(asc(estimateOptionLineItems.createdAt))
    : [];
  const optionsWithLines = options.map((option) => ({
    id: option.id,
    label: option.label,
    lineItems: optionLines.filter((line) => line.optionId === option.id),
  }));

  const data = estimateDocumentData({
    estimate,
    customer,
    job,
    lineItems: optionsWithLines[0]?.lineItems ?? [],
    org,
  });
  const buffer = await renderFieldDocumentPdf(data);
  const filename = documentFilename("Orcamento", data.number);
  const { row, created } = await storePdf(orgId, "estimate", estimateId, filename, buffer, replace);
  return { row, buffer: row.data, created: created && !existing };
}

/** Explicitly regenerates and replaces the stored PDF for a document. */
export async function regenerateDocument(orgId: string, kind: DocumentKind, documentId: string): Promise<{ row: typeof documents.$inferSelect; buffer: Buffer } | { error: string; statusCode: number }> {
  // Render first, then atomically replace the stored snapshot. A failed render
  // must not delete the previous PDF.
  const result = kind === "invoice"
    ? await ensureInvoiceDocument(orgId, documentId, true)
    : await ensureEstimateDocument(orgId, documentId, true);
  if ("error" in result) return result;
  return { row: result.row, buffer: result.buffer };
}
