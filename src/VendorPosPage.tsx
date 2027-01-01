import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createMarketplaceApi, createPortalModulesApi, createVendorCommerceApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Input, Label, NotificationBanner, PageHeader, Select, Spinner } from '@manacommunityapp/ui-kit';
import { BarcodeScanInput } from './components/BarcodeScanInput';
import { api } from './lib/api';
import { formatInr } from './lib/format';
import { NO_PROBLEMS, trackLoads } from './lib/loadProblems';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import { openPrintWindow } from './lib/shipment';
import {
  buildVendorCatalogItems,
  buildVendorCounterReceiptHtml,
  buildWhatsAppBillLink,
  computeVendorBill,
  matchCatalogItemByCode,
  type VendorPosCartLine,
  type VendorPosCatalogItem,
} from './lib/vendorPos';

const commerce = createVendorCommerceApi(api);
const marketplace = createMarketplaceApi(api);
const ext = createPortalModulesApi(api);

type TenderMode = 'CASH' | 'UPI' | 'CARD' | 'KHATA';

export default function VendorPosPage() {
  const [catalog, setCatalog] = useState<VendorPosCatalogItem[]>([]);
  const [khataParties, setKhataParties] = useState<PortalRecord[]>([]);
  const [gstProfile, setGstProfile] = useState<PortalRecord>({});
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  // Scan / search & cart
  const [scanCode, setScanCode] = useState('');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState<Record<string, VendorPosCartLine>>({});

  // Quick manual item for counter goods not yet in catalog
  const [customLabel, setCustomLabel] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customUnit, setCustomUnit] = useState('pcs');
  const [customGst, setCustomGst] = useState('5');

  // Checkout options
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [customerName, setCustomerName] = useState('Walk-in Customer');
  const [customerPhone, setCustomerPhone] = useState('');
  const [tenderMode, setTenderMode] = useState<TenderMode>('CASH');
  const [tenderedCash, setTenderedCash] = useState('');
  const [lastWhatsAppUrl, setLastWhatsAppUrl] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    const loads = trackLoads();
    const [products, listingsPage, parties, profile] = await Promise.all([
      loads.load('commerce catalog', commerce.getProducts(), []),
      loads.load('store listings', marketplace.getListings({ page: 0, size: 50 }), {
        content: [],
        totalElements: 0,
        totalPages: 0,
        number: 0,
        size: 50,
      }),
      loads.load('khata parties', ext.listVendorKhataParties(), []),
      loads.load('GST profile', ext.getVendorGstProfile(), {}),
    ]);
    setCatalog(buildVendorCatalogItems(products, listingsPage.content ?? []));
    setKhataParties(parties);
    setGstProfile(profile);
    setProblems(loads.problems());
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        (item.sku || '').toLowerCase().includes(q) ||
        (item.barcode || '').toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q),
    );
  }, [catalog, search]);

  const cartLines = useMemo(() => Object.values(cart).filter((l) => l.quantity > 0), [cart]);

  const billSummary = useMemo(
    () =>
      computeVendorBill(
        cartLines,
        tenderMode === 'CASH' && tenderedCash.trim() ? Number(tenderedCash) : null,
      ),
    [cartLines, tenderMode, tenderedCash],
  );

  function addToCart(item: VendorPosCatalogItem, qtyStep = 1) {
    setCart((prev) => {
      const existing = prev[item.key];
      const nextQty = Number(((existing?.quantity ?? 0) + qtyStep).toFixed(3));
      return {
        ...prev,
        [item.key]: { ...item, quantity: nextQty },
      };
    });
  }

  function handleBarcodeScan(code: string) {
    const hit = matchCatalogItemByCode(catalog, code);
    if (hit) {
      addToCart(hit, 1);
      setScanCode('');
      setNotice(`Scanned ${hit.label} (+1).`);
      setError('');
    } else {
      setSearch(code);
      setError(`No variant or listing matched "${code}".`);
    }
  }

  function addCustomItem(event: FormEvent) {
    event.preventDefault();
    if (!customLabel.trim() || !customPrice) return;
    const priceNum = Number(customPrice);
    if (!Number.isFinite(priceNum) || priceNum < 0) return;
    const key = `custom:${Date.now()}`;
    addToCart({
      key,
      label: customLabel.trim(),
      category: 'Counter Item',
      unit: customUnit.trim() || 'pcs',
      unitPrice: priceNum,
      gstRate: Number(customGst) || 0,
      availableStock: null,
    });
    setCustomLabel('');
    setCustomPrice('');
  }

  function setLineQty(key: string, qtyRaw: string) {
    const qty = Number(qtyRaw);
    setCart((prev) => {
      if (!Number.isFinite(qty) || qty <= 0) {
        const copy = { ...prev };
        delete copy[key];
        return copy;
      }
      return { ...prev, [key]: { ...prev[key], quantity: qty } };
    });
  }

  async function completeCounterSale() {
    if (!cartLines.length) return;
    if (tenderMode === 'KHATA' && !selectedPartyId) {
      setError('Choose a Khata party or add one under GST, Khata & Group-Buy before billing to Khata credit.');
      return;
    }
    const party = khataParties.find((p) => String(p.id) === selectedPartyId);
    const buyerDisplayName = String(party?.name || customerName.trim() || 'Walk-in Customer');
    const buyerPhone = String(party?.phone || customerPhone.trim() || '');
    const cashNum = tenderedCash.trim() ? Number(tenderedCash) : null;
    if (tenderMode === 'CASH' && cashNum != null && cashNum < billSummary.grandTotal) {
      setError('Cash tendered is less than the grand total.');
      return;
    }

    setBusy(true);
    setError('');
    setNotice('');
    try {
      let refNumber = `POS-${Date.now().toString().slice(-6)}`;

      if (tenderMode === 'KHATA' && selectedPartyId) {
        await api.post(`/khata/parties/${encodeURIComponent(selectedPartyId)}/entries`, {
          kind: 'GAVE',
          amount: billSummary.grandTotal,
          note: `Counter POS bill (${cartLines.map((l) => `${l.label} x${l.quantity}`).join(', ')})`,
        });
      }

      if (gstProfile.saved || gstProfile.legalName) {
        const inv = await ext.createVendorGstInvoice({
          buyerName: buyerDisplayName,
          buyerPhone: buyerPhone || undefined,
          notes: `Vendor Counter POS · ${tenderMode}`,
          lines: cartLines.map((l) => ({
            description: l.label,
            quantity: l.quantity,
            unit: l.unit,
            rate: l.unitPrice,
            gstRate: gstProfile.gstRegistered ? l.gstRate : 0,
          })),
        });
        if (inv.id) {
          refNumber = String(inv.invoiceNumber || refNumber);
          if (tenderMode !== 'KHATA') {
            await ext.markVendorGstInvoicePaid(String(inv.id));
          }
        }
      }

      const html = buildVendorCounterReceiptHtml({
        reference: refNumber,
        businessName: String(gstProfile.legalName || 'Mana Vendor Store'),
        gstin: gstProfile.gstin ? String(gstProfile.gstin) : null,
        customerName: buyerDisplayName,
        paymentMode: tenderMode,
        lines: cartLines,
        summary: billSummary,
      });
      const printRes = openPrintWindow(html);
      setLastWhatsAppUrl(
        buildWhatsAppBillLink({
          phone: buyerPhone,
          customerName: buyerDisplayName,
          reference: refNumber,
          total: billSummary.grandTotal,
          mode: tenderMode,
        }),
      );
      setCart({});
      setTenderedCash('');
      setNotice(
        `Counter bill ${refNumber} saved (${formatInr(billSummary.grandTotal)} · ${tenderMode}).${printRes.ok ? '' : ` ${printRes.message}`}`,
      );
      await loadAll();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Counter sale failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quick Counter POS"
        description="Barcode & loose-weight counter billing wired to your catalog, GST invoice series, Khata credit ledger, and WhatsApp bill sharing."
        actions={
          <Button variant="outline" size="sm" disabled={loading || busy} onClick={() => void loadAll()}>
            Refresh catalog
          </Button>
        }
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}
      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      {loading ? (
        <Card><CardContent className="grid min-h-48 place-items-center p-6"><Spinner label="Loading seller counter POS" /></CardContent></Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_400px]">
          <div className="space-y-6">
            <Card>
              <CardHeader><CardTitle className="text-lg">Scan Barcode or Search Items</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <BarcodeScanInput
                  id="vendor-pos-barcode"
                  label="Barcode / SKU Scanner"
                  placeholder="Scan barcode with USB scanner or camera, then press Enter"
                  value={scanCode}
                  onChange={setScanCode}
                  onScan={(code) => handleBarcodeScan(code)}
                />
                <Input
                  aria-label="Filter catalog items"
                  placeholder="Search product, SKU, barcode, or category..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <div className="grid gap-3 sm:grid-cols-2">
                  {filteredCatalog.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => addToCart(item, 1)}
                      className="flex flex-col justify-between rounded-xl border border-[var(--border)] p-3.5 text-left transition hover:border-[var(--primary)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[var(--foreground)]">{item.label}</div>
                          <div className="text-xs text-[var(--muted-foreground)]">
                            {item.category}{item.sku ? ` · SKU ${item.sku}` : ''}
                          </div>
                        </div>
                        {item.availableStock != null ? <Badge>{item.availableStock} {item.unit}</Badge> : null}
                      </div>
                      <div className="mt-2 flex items-center justify-between text-xs font-semibold">
                        <span className="font-mono text-sm">{formatInr(item.unitPrice)} / {item.unit}</span>
                        <span className="text-[var(--muted-foreground)]">GST {item.gstRate}%</span>
                      </div>
                    </button>
                  ))}
                  {!filteredCatalog.length ? (
                    <p className="text-sm text-[var(--muted-foreground)]">No matching catalog SKUs; use Quick Counter Item below.</p>
                  ) : null}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader><CardTitle className="text-lg">Add Loose / Custom Counter Item</CardTitle></CardHeader>
              <CardContent>
                <form className="grid gap-3 sm:grid-cols-4" onSubmit={addCustomItem}>
                  <Input required placeholder="Item name (e.g. Loose Rice)" value={customLabel} onChange={(e) => setCustomLabel(e.target.value)} />
                  <Input required type="number" min="0" step="0.01" placeholder="Rate ₹ *" value={customPrice} onChange={(e) => setCustomPrice(e.target.value)} />
                  <Input placeholder="Unit (kg/L/pcs)" value={customUnit} onChange={(e) => setCustomUnit(e.target.value)} />
                  <div className="flex gap-2">
                    <Input type="number" min="0" max="28" step="0.5" placeholder="GST %" value={customGst} onChange={(e) => setCustomGst(e.target.value)} />
                    <Button type="submit" variant="outline">Add</Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader><CardTitle className="text-lg">Counter Bill</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="vendor-khata-select">Customer / Khata Party</Label>
                <Select id="vendor-khata-select" value={selectedPartyId} onChange={(e) => setSelectedPartyId(e.target.value)}>
                  <option value="">Walk-in Customer</option>
                  {khataParties.map((p) => (
                    <option key={String(p.id)} value={String(p.id)}>
                      {String(p.name || 'Party')}{p.phone ? ` (${String(p.phone)})` : ''}
                    </option>
                  ))}
                </Select>
              </div>

              {!selectedPartyId ? (
                <div className="grid grid-cols-2 gap-2">
                  <Input placeholder="Customer name" value={customerName} onChange={(e) => setCustomerName(e.target.value)} />
                  <Input placeholder="WhatsApp phone" value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} />
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label htmlFor="vendor-tender">Payment Mode</Label>
                  <Select id="vendor-tender" value={tenderMode} onChange={(e) => setTenderMode(e.target.value as TenderMode)}>
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="CARD">Card</option>
                    <option value="KHATA">Khata Credit</option>
                  </Select>
                </div>
                {tenderMode === 'CASH' ? (
                  <div>
                    <Label htmlFor="vendor-cash-tendered">Cash Tendered</Label>
                    <Input id="vendor-cash-tendered" type="number" min="0" step="0.01" placeholder={billSummary.grandTotal.toFixed(2)} value={tenderedCash} onChange={(e) => setTenderedCash(e.target.value)} />
                  </div>
                ) : null}
              </div>

              <div className="space-y-2 border-t border-[var(--border)] pt-3">
                {cartLines.map((line) => (
                  <div key={line.key} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{line.label}</div>
                      <div className="text-xs text-[var(--muted-foreground)]">{formatInr(line.unitPrice)} / {line.unit} · GST {line.gstRate}%</div>
                    </div>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      aria-label={`Quantity for ${line.label}`}
                      value={String(line.quantity)}
                      onChange={(e) => setLineQty(line.key, e.target.value)}
                      className="w-20"
                    />
                  </div>
                ))}
                {!cartLines.length ? <p className="text-sm text-[var(--muted-foreground)]">Scan a barcode or tap any item to build a bill.</p> : null}
              </div>

              <div className="space-y-1 border-t border-[var(--border)] pt-3 text-sm">
                <div className="flex justify-between"><span>Taxable</span><span className="font-mono">{formatInr(billSummary.taxable)}</span></div>
                <div className="flex justify-between"><span>GST</span><span className="font-mono">{formatInr(billSummary.gstAmount)}</span></div>
                <div className="flex justify-between text-base font-bold"><span>Grand Total</span><span className="font-mono">{formatInr(billSummary.grandTotal)}</span></div>
                {tenderMode === 'CASH' && tenderedCash.trim() && billSummary.changeAmount > 0 ? (
                  <div className="flex justify-between text-xs font-semibold text-indigo-700"><span>Change</span><span className="font-mono">{formatInr(billSummary.changeAmount)}</span></div>
                ) : null}
              </div>

              <Button className="w-full" disabled={busy || !cartLines.length} loading={busy} onClick={() => void completeCounterSale()}>
                {tenderMode === 'KHATA' ? 'Post to Khata & Issue Bill' : 'Complete Bill & Print Receipt'}
              </Button>

              {lastWhatsAppUrl ? (
                <a
                  href={lastWhatsAppUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="block rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-center text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Share Last Bill via WhatsApp
                </a>
              ) : null}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
