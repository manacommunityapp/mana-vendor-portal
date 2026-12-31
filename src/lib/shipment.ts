export type ShipmentStatus =
  | 'CONFIRMED'
  | 'PICKING'
  | 'PACKED'
  | 'LABEL_READY'
  | 'SCAN_REQUIRED'
  | 'READY_FOR_PICKUP'
  | 'PICKED_UP'
  | 'IN_TRANSIT'
  | 'AT_GATE'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'ON_HOLD'
  | 'FAILED_ATTEMPT'
  | 'RETURN_INITIATED'
  | 'RETURN_IN_TRANSIT'
  | 'RETURN_RECEIVED'
  | 'DISPUTED'
  | 'CANCELLED';

export type ShipmentIdentityMode = 'CARRIER_AWB' | 'MANA_INTERNAL';
export type PairingState = 'UNPAIRED' | 'AWB_SCANNED' | 'PAIRED' | 'MISMATCH' | 'DUPLICATE';
export type ShipmentDocumentKind =
  | 'CARRIER_LABEL'
  | 'MANA_PACKAGE_LABEL'
  | 'INVOICE_PACKING_SLIP'
  | 'DISPATCH_MANIFEST'
  | 'HANDOVER_RECEIPT';
export type PrintPaperFormat = 'THERMAL_4X6' | 'A4';
export type ScannerInputMode = 'CAMERA' | 'KEYBOARD_WEDGE' | 'MANUAL_OVERRIDE';

export interface ShipmentLineItem {
  id: string;
  sku: string;
  name: string;
  variant?: string;
  quantity: number;
  pickedQuantity: number;
  unitPrice: number;
  batchNumber?: string;
  expiryDate?: string;
  requiresColdChain?: boolean;
  packed: boolean;
}

export interface ShipmentDocumentRecord {
  kind: ShipmentDocumentKind;
  format: PrintPaperFormat;
  version: number;
  documentUrl?: string;
  generatedAt: string;
  printCount: number;
  lastPrintedAt?: string;
  lastReprintReason?: string;
}

export interface ShipmentScanEvent {
  id: string;
  shipmentId: string;
  status: ShipmentStatus;
  label: string;
  actorRole: 'PARTNER' | 'FIELD' | 'GATE' | 'SYSTEM' | 'CARRIER';
  actorName?: string;
  scannerMode?: ScannerInputMode;
  locationLabel?: string;
  occurredAt: string;
  note?: string;
  isStaffOnly?: boolean;
}

export interface ShipmentDto {
  shipmentId: string;
  orderId: string;
  orderNumber: string;
  suborderId?: string;
  vendorId: number;
  vendorName: string;
  communityId?: number;
  routeId?: string;
  batchId?: string;
  identityMode: ShipmentIdentityMode;
  carrierCode?: string;
  carrierName?: string;
  awbNumber?: string;
  packageQrToken: string;
  packageShortCode: string;
  pairingState: PairingState;
  status: ShipmentStatus;
  orderStatus: string;
  slaDeadlineIso: string;
  destinationType: 'COMMUNITY_GATE' | 'DOORSTEP' | 'CLUBHOUSE_HUB';
  recipientName: string;
  recipientFlat: string;
  recipientPhone?: string;
  deliveryWindow?: string;
  paymentMode: 'PREPAID' | 'COD';
  codAmount: number;
  isPerishable: boolean;
  shelfNumber?: string;
  items: ShipmentLineItem[];
  documents: ShipmentDocumentRecord[];
  events: ShipmentScanEvent[];
  stockFlaggedReason?: string;
  failureReason?: string;
  attemptCount: number;
}

export interface DispatchBatchDto {
  batchId: string;
  manifestCode: string;
  vendorId: number;
  vendorName: string;
  routeLabel: string;
  carrierCode?: string;
  carrierName: string;
  shipmentIds: string[];
  requiredCount: number;
  scannedCount: number;
  exceptionCount: number;
  totalCodAmount: number;
  status: 'DRAFT' | 'READY_FOR_PICKUP' | 'HANDED_OVER' | 'AT_GATE' | 'RECONCILED';
  pickupAgentName?: string;
  pickupAgentDeviceId?: string;
  handedOverAt?: string;
  manifestDocumentUrl?: string;
  createdAt: string;
}

export interface DualScanValidationResult {
  ok: boolean;
  nextStep: 'SCAN_AWB' | 'SCAN_PACKAGE_QR' | 'PAIR_CONFIRMED';
  pairingState: PairingState;
  errorCode?:
    | 'MALFORMED_CODE'
    | 'WRONG_ORDER_OR_AWB'
    | 'ALREADY_PAIRED'
    | 'WRONG_VENDOR_OR_ROUTE'
    | 'MISSING_AWB_FIRST'
    | 'DUPLICATE_SCAN';
  message: string;
}

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
  CONFIRMED: 'Confirmed',
  PICKING: 'Picking',
  PACKED: 'Packed',
  LABEL_READY: 'Label Ready',
  SCAN_REQUIRED: 'Scan Required',
  READY_FOR_PICKUP: 'Ready for Pickup',
  PICKED_UP: 'Picked Up',
  IN_TRANSIT: 'In Transit',
  AT_GATE: 'At Gate',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  ON_HOLD: 'On Hold',
  FAILED_ATTEMPT: 'Failed Attempt',
  RETURN_INITIATED: 'Return Initiated',
  RETURN_IN_TRANSIT: 'Return In Transit',
  RETURN_RECEIVED: 'Return Received',
  DISPUTED: 'Disputed',
  CANCELLED: 'Cancelled',
};

export function validateDualScanStep(params: {
  shipment: ShipmentDto;
  step: 'SCAN_AWB' | 'SCAN_PACKAGE_QR';
  scannedCode: string;
  allShipments?: ShipmentDto[];
}): DualScanValidationResult {
  const raw = params.scannedCode.trim();
  if (!raw || raw.length < 4) {
    return {
      ok: false,
      nextStep: params.step,
      pairingState: params.shipment.pairingState,
      errorCode: 'MALFORMED_CODE',
      message: 'Malformed or unreadable code. Re-scan or enter the full code manually.',
    };
  }

  const normalized = raw.toUpperCase();
  const expectedPrimary = (
    params.shipment.identityMode === 'CARRIER_AWB'
      ? params.shipment.awbNumber || params.shipment.shipmentId
      : params.shipment.shipmentId
  ).toUpperCase();
  const expectedPackageQr = params.shipment.packageQrToken.toUpperCase();

  if (params.shipment.pairingState === 'PAIRED') {
    return {
      ok: false,
      nextStep: 'PAIR_CONFIRMED',
      pairingState: 'DUPLICATE',
      errorCode: 'ALREADY_PAIRED',
      message: `Shipment ${params.shipment.shipmentId} is already paired. Move to the next parcel.`,
    };
  }

  if (params.step === 'SCAN_AWB') {
    if (normalized === expectedPackageQr) {
      return {
        ok: false,
        nextStep: 'SCAN_AWB',
        pairingState: 'MISMATCH',
        errorCode: 'MISSING_AWB_FIRST',
        message: 'Scan the shipping label AWB or Mana Shipment ID first, then scan the package QR.',
      };
    }

    const other = params.allShipments?.find(
      (s) =>
        s.shipmentId !== params.shipment.shipmentId &&
        ((s.awbNumber && s.awbNumber.toUpperCase() === normalized) ||
          s.shipmentId.toUpperCase() === normalized),
    );
    if (other) {
      return {
        ok: false,
        nextStep: 'SCAN_AWB',
        pairingState: 'MISMATCH',
        errorCode: 'WRONG_VENDOR_OR_ROUTE',
        message: `Code belongs to order ${other.orderNumber} (${other.vendorName}), not ${params.shipment.orderNumber}.`,
      };
    }

    if (normalized !== expectedPrimary) {
      return {
        ok: false,
        nextStep: 'SCAN_AWB',
        pairingState: 'MISMATCH',
        errorCode: 'WRONG_ORDER_OR_AWB',
        message: `Expected ${expectedPrimary}, but scanned ${normalized}. Check the label on the parcel.`,
      };
    }

    return {
      ok: true,
      nextStep: 'SCAN_PACKAGE_QR',
      pairingState: 'AWB_SCANNED',
      message: `Primary ID ${expectedPrimary} verified. Now scan the unique Package QR.`,
    };
  }

  if (normalized === expectedPrimary) {
    return {
      ok: false,
      nextStep: 'SCAN_PACKAGE_QR',
      pairingState: 'DUPLICATE',
      errorCode: 'DUPLICATE_SCAN',
      message: 'You scanned the shipping label AWB again. Now scan the unique Package QR on the pouch.',
    };
  }

  const usedElsewhere = params.allShipments?.find(
    (s) => s.shipmentId !== params.shipment.shipmentId && s.packageQrToken.toUpperCase() === normalized,
  );
  if (usedElsewhere) {
    return {
      ok: false,
      nextStep: 'SCAN_PACKAGE_QR',
      pairingState: 'DUPLICATE',
      errorCode: 'ALREADY_PAIRED',
      message: `Package QR ${normalized} is already assigned to ${usedElsewhere.orderNumber}.`,
    };
  }

  if (normalized !== expectedPackageQr) {
    return {
      ok: false,
      nextStep: 'SCAN_PACKAGE_QR',
      pairingState: 'MISMATCH',
      errorCode: 'WRONG_ORDER_OR_AWB',
      message: `Package QR mismatch. Expected ${expectedPackageQr}, got ${normalized}.`,
    };
  }

  return {
    ok: true,
    nextStep: 'PAIR_CONFIRMED',
    pairingState: 'PAIRED',
    message: `Pair confirmed: ${expectedPrimary} ↔ ${expectedPackageQr}`,
  };
}

export function computeBatchCounts(shipments: ShipmentDto[]) {
  const requiredCount = shipments.length;
  const scannedCount = shipments.filter((s) => s.pairingState === 'PAIRED').length;
  const exceptionCount = shipments.filter(
    (s) =>
      s.pairingState === 'MISMATCH' ||
      s.pairingState === 'DUPLICATE' ||
      s.status === 'ON_HOLD' ||
      s.status === 'DISPUTED',
  ).length;
  return {
    requiredCount,
    scannedCount,
    exceptionCount,
    readyForPickup: requiredCount > 0 && scannedCount === requiredCount && exceptionCount === 0,
  };
}

function escapeHtml(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pageSizeCss(format: PrintPaperFormat): string {
  return format === 'THERMAL_4X6' ? '4in 6in' : 'A4 portrait';
}

export function buildShipmentDocumentHtml(
  shipment: ShipmentDto,
  kind: Exclude<ShipmentDocumentKind, 'DISPATCH_MANIFEST' | 'HANDOVER_RECEIPT'>,
  format: PrintPaperFormat,
): string {
  const primaryId =
    shipment.identityMode === 'CARRIER_AWB'
      ? shipment.awbNumber || shipment.shipmentId
      : shipment.shipmentId;
  const identityHeading =
    shipment.identityMode === 'CARRIER_AWB'
      ? `${shipment.carrierName || shipment.carrierCode || 'Carrier'} · AWB`
      : 'Mana Internal Route · Shipment ID';

  if (kind === 'INVOICE_PACKING_SLIP') {
    const rows = shipment.items
      .map(
        (it) =>
          `<tr><td>${escapeHtml(it.name)}${it.variant ? ` (${escapeHtml(it.variant)})` : ''}</td><td>${escapeHtml(it.sku)}</td><td style="text-align:right">${it.quantity}</td><td style="text-align:right">₹${(it.unitPrice * it.quantity).toFixed(2)}</td></tr>`,
      )
      .join('');
    const subtotal = shipment.items.reduce((acc, it) => acc + it.unitPrice * it.quantity, 0);
    return `<!doctype html><html><head><meta charset="utf-8"><title>Invoice ${escapeHtml(shipment.orderNumber)}</title><style>
      @page { size: ${pageSizeCss(format)}; margin: 12mm; }
      body { font-family: Arial, sans-serif; color: #131B2E; font-size: 12px; }
      h1 { font-size: 16px; margin: 0 0 4px; }
      .muted { color: #434655; font-size: 11px; }
      table { width: 100%; border-collapse: collapse; margin-top: 12px; }
      th, td { border-bottom: 1px solid #CBD5E1; padding: 6px 4px; text-align: left; }
      .total { margin-top: 12px; font-weight: bold; text-align: right; font-size: 14px; }
    </style></head><body>
      <h1>Invoice &amp; Packing Slip</h1>
      <div class="muted">Order #${escapeHtml(shipment.orderNumber)} · Shipment ${escapeHtml(shipment.shipmentId)}</div>
      <p><strong>Seller:</strong> ${escapeHtml(shipment.vendorName)}<br><strong>Deliver to:</strong> ${escapeHtml(shipment.recipientName)} (${escapeHtml(shipment.recipientFlat)})</p>
      <table><thead><tr><th>Item</th><th>SKU</th><th style="text-align:right">Qty</th><th style="text-align:right">Amount</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="total">Total (${escapeHtml(shipment.paymentMode)}): ₹${subtotal.toFixed(2)}</div>
      <p class="muted">Place this packing slip inside the parcel. Do not use it in place of the scannable shipping label.</p>
    </body></html>`;
  }

  if (kind === 'MANA_PACKAGE_LABEL') {
    return `<!doctype html><html><head><meta charset="utf-8"><title>Package Label ${escapeHtml(shipment.packageShortCode)}</title><style>
      @page { size: ${pageSizeCss(format)}; margin: 6mm; }
      body { font-family: Arial, sans-serif; color: #131B2E; border: 2px solid #131B2E; padding: 12px; }
      .tag { font-size: 11px; font-weight: bold; letter-spacing: 0.6px; text-transform: uppercase; color: #1E40AF; }
      .big { font-size: 22px; font-weight: bold; margin: 6px 0; }
      .qr { font-family: monospace; font-size: 14px; padding: 10px; border: 1px dashed #131B2E; margin: 10px 0; }
    </style></head><body>
      <div class="tag">Mana Package QR Label</div>
      <div class="big">${escapeHtml(shipment.packageShortCode)}</div>
      <div>Shipment: <strong>${escapeHtml(shipment.shipmentId)}</strong> · Order #${escapeHtml(shipment.orderNumber)}</div>
      <div class="qr">PKG QR TOKEN: ${escapeHtml(shipment.packageQrToken)}</div>
      <div>Destination: ${escapeHtml(shipment.recipientFlat)} · ${escapeHtml(shipment.recipientName)}</div>
    </body></html>`;
  }

  return `<!doctype html><html><head><meta charset="utf-8"><title>Label ${escapeHtml(primaryId)}</title><style>
    @page { size: ${pageSizeCss(format)}; margin: 6mm; }
    body { font-family: Arial, sans-serif; color: #131B2E; border: 2px solid #131B2E; padding: 12px; }
    .head { display: flex; justify-content: space-between; border-bottom: 2px solid #131B2E; padding-bottom: 6px; }
    .awb { font-family: monospace; font-size: 20px; font-weight: bold; letter-spacing: 1px; margin: 10px 0; padding: 8px; background: #F1F5F9; border: 1px solid #131B2E; }
    .box { border-top: 1px solid #CBD5E1; padding-top: 8px; margin-top: 8px; font-size: 12px; }
  </style></head><body>
    <div class="head"><strong>${escapeHtml(identityHeading)}</strong><span>${escapeHtml(format)}</span></div>
    <div class="awb">${escapeHtml(primaryId)}</div>
    <div><strong>To:</strong> ${escapeHtml(shipment.recipientName)} — ${escapeHtml(shipment.recipientFlat)}</div>
    <div><strong>Route:</strong> ${escapeHtml(shipment.destinationType)} ${shipment.deliveryWindow ? `(${escapeHtml(shipment.deliveryWindow)})` : ''}</div>
    <div class="box"><strong>Payment:</strong> ${shipment.paymentMode === 'COD' ? `COD COLLECT ₹${shipment.codAmount.toFixed(0)}` : 'PREPAID'}</div>
    <div class="box"><strong>From:</strong> ${escapeHtml(shipment.vendorName)} · Order #${escapeHtml(shipment.orderNumber)}</div>
    <div class="box"><strong>Package QR Pair Ref:</strong> ${escapeHtml(shipment.packageQrToken)}</div>
  </body></html>`;
}

export function buildDispatchManifestHtml(batch: DispatchBatchDto, shipments: ShipmentDto[]): string {
  const rows = shipments
    .map(
      (s, i) =>
        `<tr><td>${i + 1}</td><td>${escapeHtml(s.orderNumber)}</td><td>${escapeHtml(s.awbNumber || s.shipmentId)}</td><td>${escapeHtml(s.packageShortCode)}</td><td>${escapeHtml(s.recipientFlat)}</td><td>${s.paymentMode === 'COD' ? `₹${s.codAmount}` : 'Prepaid'}</td></tr>`,
    )
    .join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>Manifest ${escapeHtml(batch.manifestCode)}</title><style>
    @page { size: A4 portrait; margin: 12mm; }
    body { font-family: Arial, sans-serif; color: #131B2E; font-size: 12px; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #CBD5E1; padding: 6px; text-align: left; }
    .sign { margin-top: 32px; display: flex; justify-content: space-between; }
  </style></head><body>
    <h1>Mana Dispatch Manifest · ${escapeHtml(batch.manifestCode)}</h1>
    <div>Vendor: ${escapeHtml(batch.vendorName)} · Carrier: ${escapeHtml(batch.carrierName)} · Route: ${escapeHtml(batch.routeLabel)}</div>
    <div>Packages: ${batch.scannedCount}/${batch.requiredCount} · Exceptions: ${batch.exceptionCount} · Total COD: ₹${batch.totalCodAmount.toFixed(2)}</div>
    <table><thead><tr><th>#</th><th>Order</th><th>AWB / Shipment</th><th>Pkg Code</th><th>Flat</th><th>COD</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="sign"><div>Seller Signature: ___________________</div><div>Pickup Agent (${escapeHtml(batch.pickupAgentName || 'Pending')}): ___________________</div></div>
  </body></html>`;
}

export function buildFreshPicklistPrintHtml(
  picklists: Array<{ picklistRef: string; manifestDate: string; status?: string | null; totalOrders?: number | null; totalItems?: number | null }>,
): string {
  const rows = picklists
    .map(
      (p, i) =>
        `<tr><td>${i + 1}</td><td style="font-family:monospace">${escapeHtml(p.picklistRef)}</td><td>${escapeHtml(p.manifestDate)}</td><td>${escapeHtml(p.status ?? '')}</td><td style="text-align:right">${escapeHtml(p.totalOrders ?? 0)}</td><td style="text-align:right">${escapeHtml(p.totalItems ?? 0)}</td></tr>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Fresh Picklists</title><style>
    @page { size: A4 portrait; margin: 12mm; }
    body { font-family: Arial, sans-serif; color: #131B2E; font-size: 12px; }
    h1 { font-size: 18px; margin: 0 0 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 12px; }
    th, td { border: 1px solid #CBD5E1; padding: 6px; text-align: left; }
  </style></head><body>
    <h1>Mana Fresh Packing Picklists</h1>
    <div>Printed: ${escapeHtml(new Date().toLocaleString())} · Total picklists: ${picklists.length}</div>
    <table><thead><tr><th>#</th><th>Picklist Ref</th><th>Date</th><th>Status</th><th style="text-align:right">Orders</th><th style="text-align:right">Items</th></tr></thead><tbody>${rows}</tbody></table>
  </body></html>`;
}

export function buildFreshDeliverySheetHtml(
  deliveries: Array<{ orderNumber?: string | null; customerName?: string | null; address?: string | null; slot?: string | null; items?: string | null; status?: string | null; cashToCollect?: number | null }>,
): string {
  const rows = deliveries
    .map(
      (d, i) =>
        `<tr><td>${i + 1}</td><td style="font-family:monospace">${escapeHtml(d.orderNumber)}</td><td>${escapeHtml(d.customerName || 'Resident')}</td><td>${escapeHtml(d.address)}</td><td>${escapeHtml(d.slot)}</td><td>${escapeHtml(d.items)}</td><td style="text-align:right">${d.cashToCollect != null && d.cashToCollect > 0 ? `₹${d.cashToCollect}` : 'Prepaid'}</td><td>${escapeHtml(d.status)}</td></tr>`,
    )
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Fresh Delivery Sheet</title><style>
    @page { size: A4 landscape; margin: 10mm; }
    body { font-family: Arial, sans-serif; color: #131B2E; font-size: 11px; }
    h1 { font-size: 16px; margin: 0 0 6px; }
    table { width: 100%; border-collapse: collapse; margin-top: 10px; }
    th, td { border: 1px solid #CBD5E1; padding: 5px; text-align: left; }
    .sign { margin-top: 24px; display: flex; justify-content: space-between; }
  </style></head><body>
    <h1>Mana Fresh Delivery Run Sheet</h1>
    <div>Printed: ${escapeHtml(new Date().toLocaleString())} · Drops: ${deliveries.length}</div>
    <table><thead><tr><th>#</th><th>Order</th><th>Customer</th><th>Address</th><th>Slot</th><th>Items</th><th style="text-align:right">COD</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>
    <div class="sign"><div>Runner Signature: ___________________</div><div>Hub Dispatch Check: ___________________</div></div>
  </body></html>`;
}

/**
 * Opens an isolated browser print preview window and triggers `window.print()`.
 * Returns `{ ok: false }` if popups are blocked — callers must not advance order status on failure.
 */
export function openPrintWindow(html: string): { ok: boolean; message: string } {
  const win = window.open('', '_blank', 'width=900,height=700');
  if (!win) {
    return {
      ok: false,
      message: 'Print popup was blocked by your browser. Allow popups for this portal and try again. Order status was not changed.',
    };
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
  window.setTimeout(() => {
    try {
      win.print();
    } catch {
      // Leave the printable document open so the user can trigger Ctrl+P manually.
    }
  }, 200);
  return { ok: true, message: 'Printable document opened in browser print dialog.' };
}
