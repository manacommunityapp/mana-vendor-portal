import type { MarketplaceListing, VendorCommerceProduct } from '@manacommunityapp/types';

export interface VendorPosCatalogItem {
  key: string;
  label: string;
  category: string;
  sku?: string;
  barcode?: string;
  unit: string;
  unitPrice: number;
  gstRate: number;
  availableStock: number | null;
}

export interface VendorPosCartLine extends VendorPosCatalogItem {
  quantity: number;
}

export interface VendorBillSummary {
  taxable: number;
  gstAmount: number;
  grandTotal: number;
  changeAmount: number;
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function buildVendorCatalogItems(
  commerceProducts: readonly VendorCommerceProduct[],
  listings: readonly MarketplaceListing[],
): VendorPosCatalogItem[] {
  const out: VendorPosCatalogItem[] = [];
  const seenKeys = new Set<string>();

  for (const product of commerceProducts) {
    const productName = product.name || product.productName || 'Product';
    const rawProduct = product as VendorCommerceProduct & { hsnCode?: string; gstRate?: number };
    const defaultGst = Number(rawProduct.gstRate ?? 5);
    for (const variant of product.variants ?? []) {
      const rawVar = variant as typeof variant & {
        barcode?: string | null;
        defaultCommunityPrice?: number | null;
        mrp?: number | null;
        unitOfMeasure?: string | null;
      };
      const key = `var:${variant.id}`;
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      out.push({
        key,
        label: variant.variantName ? `${productName} · ${variant.variantName}` : productName,
        category: product.category || 'Commerce',
        sku: variant.sku || undefined,
        barcode: rawVar.barcode || variant.sku || undefined,
        unit: rawVar.unitOfMeasure || 'pcs',
        unitPrice: Number(rawVar.defaultCommunityPrice ?? rawVar.mrp ?? 0),
        gstRate: defaultGst,
        availableStock: variant.availableStock ?? null,
      });
    }
  }

  for (const listing of listings) {
    const key = `lst:${listing.id}`;
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    out.push({
      key,
      label: listing.title,
      category: listing.category || 'Store Listing',
      unit: listing.priceUnit || 'pcs',
      unitPrice: Number(listing.price ?? 0),
      gstRate: 0,
      availableStock: listing.availableQuantity ?? null,
    });
  }

  return out;
}

export function matchCatalogItemByCode(
  items: readonly VendorPosCatalogItem[],
  code: string,
): VendorPosCatalogItem | undefined {
  const needle = code.trim().toLowerCase();
  if (!needle) return undefined;
  return items.find(
    (item) =>
      (item.barcode && item.barcode.trim().toLowerCase() === needle) ||
      (item.sku && item.sku.trim().toLowerCase() === needle) ||
      item.label.trim().toLowerCase() === needle,
  );
}

export function computeVendorBill(
  lines: ReadonlyArray<Pick<VendorPosCartLine, 'quantity' | 'unitPrice' | 'gstRate'>>,
  tenderedAmount?: number | null,
): VendorBillSummary {
  let taxable = 0;
  let gstAmount = 0;
  for (const line of lines) {
    const qty = Math.max(0, Number(line.quantity) || 0);
    const rate = Math.max(0, Number(line.unitPrice) || 0);
    const lineTaxable = r2(qty * rate);
    const lineGst = r2((lineTaxable * Math.max(0, Number(line.gstRate) || 0)) / 100);
    taxable += lineTaxable;
    gstAmount += lineGst;
  }
  taxable = r2(taxable);
  gstAmount = r2(gstAmount);
  const grandTotal = r2(taxable + gstAmount);
  const changeAmount =
    tenderedAmount != null && tenderedAmount >= grandTotal ? r2(tenderedAmount - grandTotal) : 0;
  return { taxable, gstAmount, grandTotal, changeAmount };
}

function escapeHtml(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const inr = (n: number | null | undefined): string => `₹${Number(n ?? 0).toFixed(2)}`;

export function buildVendorCounterReceiptHtml(params: {
  reference: string;
  businessName: string;
  gstin?: string | null;
  customerName: string;
  paymentMode: string;
  lines: readonly VendorPosCartLine[];
  summary: VendorBillSummary;
}): string {
  const rows = params.lines
    .map(
      (line) =>
        `<tr><td>${escapeHtml(line.label)}</td><td class="r">${line.quantity} ${escapeHtml(line.unit)}</td><td class="r">${inr(line.unitPrice)}</td><td class="r">${inr(line.quantity * line.unitPrice)}</td></tr>`,
    )
    .join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>Receipt ${escapeHtml(params.reference)}</title><style>
    @page { size: 80mm auto; margin: 4mm; }
    body { font-family: monospace; font-size: 12px; width: 72mm; margin: 0 auto; color: #111; }
    h1 { font-size: 14px; margin: 0 0 2px; text-align: center; }
    .sub { text-align: center; font-size: 11px; margin-bottom: 6px; }
    .meta { border-top: 1px dashed #666; border-bottom: 1px dashed #666; padding: 6px 0; margin-bottom: 6px; font-size: 11px; }
    table { width: 100%; border-collapse: collapse; }
    th, td { padding: 3px 0; text-align: left; }
    .r { text-align: right; }
    .totals { border-top: 1px dashed #666; margin-top: 6px; padding-top: 6px; }
    .row { display: flex; justify-content: space-between; margin: 2px 0; }
    .grand { font-weight: bold; font-size: 14px; border-top: 1px solid #111; padding-top: 4px; margin-top: 4px; }
  </style></head><body>
    <h1>${escapeHtml(params.businessName || 'MANA VENDOR POS')}</h1>
    ${params.gstin ? `<div class="sub">GSTIN: ${escapeHtml(params.gstin)}</div>` : ''}
    <div class="meta">
      <div>Ref: <strong>${escapeHtml(params.reference)}</strong></div>
      <div>Date: ${escapeHtml(new Date().toLocaleString('en-IN'))}</div>
      <div>Customer: ${escapeHtml(params.customerName || 'Walk-in Customer')}</div>
      <div>Payment: ${escapeHtml(params.paymentMode)}</div>
    </div>
    <table><thead><tr><th>Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amt</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="totals">
      <div class="row"><span>Taxable</span><span>${inr(params.summary.taxable)}</span></div>
      ${params.summary.gstAmount > 0 ? `<div class="row"><span>GST</span><span>${inr(params.summary.gstAmount)}</span></div>` : ''}
      <div class="row grand"><span>Total</span><span>${inr(params.summary.grandTotal)}</span></div>
      ${params.summary.changeAmount > 0 ? `<div class="row"><span>Change</span><span>${inr(params.summary.changeAmount)}</span></div>` : ''}
    </div>
  </body></html>`;
}

export function buildWhatsAppBillLink(params: {
  phone?: string | null;
  customerName: string;
  reference: string;
  total: number;
  mode: string;
}): string {
  const digits = String(params.phone ?? '').replace(/\D/g, '');
  const normalizedPhone = digits.length === 10 ? `91${digits}` : digits;
  const text = `Hello ${params.customerName || 'Customer'}, bill ${params.reference} for ₹${params.total.toFixed(2)} (${params.mode}) recorded at Mana Vendor POS. Thank you!`;
  const base = normalizedPhone ? `https://wa.me/${normalizedPhone}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}
