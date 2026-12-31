import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createFreshApi } from '@manacommunityapp/api-sdk';
import type {
  FreshFulfilmentLocationSummary,
  FreshPicklistSummary,
  FreshProcessingBatch,
  FreshVendorCapability,
  FreshVendorDelivery,
  FreshVendorDocument,
  FreshVendorStaffMembership,
} from '@manacommunityapp/types';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  Label,
  NotificationBanner,
  PageHeader,
  Select,
  Spinner,
  StatCard,
  Textarea,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { formatInr, humanizeEnum, statusBadgeVariant } from './lib/format';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';
import { buildFreshDeliverySheetHtml, buildFreshPicklistPrintHtml, openPrintWindow } from './lib/shipment';

const freshApi = createFreshApi(api);
type Tab = 'overview' | 'onboarding' | 'production' | 'fulfilment' | 'settlements';

const CAPABILITY_TYPES = [
  'VEGETABLE_SUPPLIER',
  'FRUIT_SUPPLIER',
  'FRESH_CUT_PROCESSOR',
  'DAIRY_VENDOR',
  'BATTER_MANUFACTURER',
  'CHICKEN_SUPPLIER',
  'MUTTON_SUPPLIER',
  'SEAFOOD_SUPPLIER',
];

export default function VendorFreshPage({ vendorIdProp }: { vendorIdProp?: number | null }) {
  const [tab, setTab] = useState<Tab>('overview');
  const [memberships, setMemberships] = useState<FreshVendorStaffMembership[]>([]);
  const [vendorIdInput, setVendorIdInput] = useState(() => (vendorIdProp ? String(vendorIdProp) : ''));
  const [capabilities, setCapabilities] = useState<FreshVendorCapability[]>([]);
  const [documents, setDocuments] = useState<FreshVendorDocument[]>([]);
  const [batches, setBatches] = useState<FreshProcessingBatch[]>([]);
  const [deliveries, setDeliveries] = useState<FreshVendorDelivery[]>([]);
  const [picklists, setPicklists] = useState<FreshPicklistSummary[]>([]);
  const [locations, setLocations] = useState<FreshFulfilmentLocationSummary[]>([]);
  const [settlements, setSettlements] = useState<Array<Record<string, unknown>>>([]);

  const [capType, setCapType] = useState('VEGETABLE_SUPPLIER');
  const [fssai, setFssai] = useState('');
  const [docType, setDocType] = useState('FSSAI_LICENSE');
  const [docUrl, setDocUrl] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [bankIfsc, setBankIfsc] = useState('');
  const [bankHolder, setBankHolder] = useState('');
  const [bankName, setBankName] = useState('');

  const [csvText, setCsvText] = useState(
    'name,category,freshCategory,sku,packSize,unitPrice,costPrice\nFresh Tomato,Fresh Produce,VEGETABLES,FRSH-TOM-1KG,1 kg,45,35',
  );
  const [waCaption, setWaCaption] = useState('');
  const [simProductId, setSimProductId] = useState('');
  const [simCost, setSimCost] = useState('');
  const [simResult, setSimResult] = useState<Record<string, unknown> | null>(null);

  const [batchQty, setBatchQty] = useState('50');
  const [batchProductId, setBatchProductId] = useState('');
  const [stockSku, setStockSku] = useState('');
  const [stockLocId, setStockLocId] = useState('');
  const [stockQty, setStockQty] = useState('');
  const [otpMap, setOtpMap] = useState<Record<number, string>>({});

  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const resolvedVendorId = Number(vendorIdInput) || memberships[0]?.vendorId || vendorIdProp || 0;

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const loads = trackLoads();
      const [mems, delivs, pkl, locs] = await Promise.all([
        loads.load('your memberships', freshApi.getMyMemberships(), []),
        loads.load('deliveries', freshApi.getMyDeliveries(), []),
        loads.load('picklists', freshApi.getPicklists(), []),
        loads.load('locations', freshApi.getLocations(), []),
      ]);
      setMemberships(mems);
      setDeliveries(delivs);
      setPicklists(pkl);
      setLocations(locs);

      const vid = Number(vendorIdInput) || mems[0]?.vendorId || vendorIdProp || 0;
      if (vid > 0) {
        if (!vendorIdInput) setVendorIdInput(String(vid));
        const [caps, docs, procBatches, stls] = await Promise.all([
          loads.load('capabilities', freshApi.getVendorCapabilities(vid), []),
          loads.load('documents', freshApi.getVendorDocuments(vid), []),
          loads.load('processing batches', freshApi.getProcessingBatches(vid), []),
          loads.load('settlements', freshApi.getVendorSettlements(vid), []),
        ]);
        setCapabilities(caps);
        setDocuments(docs);
        setBatches(procBatches);
        setSettlements(stls);
      }
      setProblems(loads.problems());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load Mana Fresh vendor operations.');
    } finally {
      setLoading(false);
    }
  }, [vendorIdInput, vendorIdProp]);

  useEffect(() => {
    void load();
  }, [load]);

  async function applyCapability(e: FormEvent) {
    e.preventDefault();
    if (!resolvedVendorId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await freshApi.applyVendorCapability({
        vendorId: resolvedVendorId,
        capabilityType: capType,
        fssaiLicenseNumber: fssai.trim() || undefined,
        coldStorageAvailable: true,
      });
      setNotice('Capability application submitted for platform review.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Capability request failed.');
    } finally {
      setBusy(false);
    }
  }

  async function uploadDocument(e: FormEvent) {
    e.preventDefault();
    if (!resolvedVendorId || !docUrl.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await freshApi.uploadVendorDocument({ vendorId: resolvedVendorId, documentType: docType, fileUrl: docUrl.trim() });
      setDocUrl('');
      setNotice('Compliance document uploaded.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Document upload failed.');
    } finally {
      setBusy(false);
    }
  }

  async function saveBank(e: FormEvent) {
    e.preventDefault();
    if (!resolvedVendorId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await freshApi.saveVendorBankDetails({
        vendorId: resolvedVendorId,
        bankAccountNumber: bankAccount,
        bankIfsc,
        bankAccountHolder: bankHolder,
        bankName,
      });
      setNotice('Fresh payout bank details saved.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Bank details save failed.');
    } finally {
      setBusy(false);
    }
  }

  async function importCsv() {
    if (!resolvedVendorId || !csvText.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const imported = await freshApi.importCatalogCsv(resolvedVendorId, csvText);
      setNotice(`Imported ${imported.length} Fresh SKUs from CSV.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'CSV import failed.');
    } finally {
      setBusy(false);
    }
  }

  async function importWhatsApp() {
    if (!resolvedVendorId || !waCaption.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const created = await freshApi.ingestWhatsAppListing({ vendorId: resolvedVendorId, caption: waCaption });
      setWaCaption('');
      setNotice(`Created ${created.length} Fresh listings from WhatsApp caption.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'WhatsApp listing parse failed.');
    } finally {
      setBusy(false);
    }
  }

  async function simulatePrice(e: FormEvent) {
    e.preventDefault();
    if (!simProductId || !simCost) return;
    setBusy(true);
    setError('');
    try {
      setSimResult(await freshApi.simulatePricing({ vendorProductId: Number(simProductId), vendorCostPrice: Number(simCost) }));
      setNotice('Pricing simulated and queued for approval.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Pricing simulation failed.');
    } finally {
      setBusy(false);
    }
  }

  async function createBatch(e: FormEvent) {
    e.preventDefault();
    if (!resolvedVendorId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await freshApi.createProcessingBatch({
        vendorId: resolvedVendorId,
        vendorProductId: batchProductId ? Number(batchProductId) : undefined,
        rawMaterialInputQty: Number(batchQty) || 10,
      });
      setNotice('Production batch created.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Batch creation failed.');
    } finally {
      setBusy(false);
    }
  }

  async function releaseBatch(batchId: number, decision: 'APPROVED' | 'QUARANTINED') {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await freshApi.releaseProcessingBatch(batchId, { releaseDecision: decision, temperatureVerifiedCelsius: 4 });
      setNotice(`Batch #${batchId} marked ${decision}.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Batch release failed.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyHandover(groupId: number) {
    const otp = otpMap[groupId] ?? '';
    if (!otp.trim()) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await freshApi.verifyDeliveryHandover(groupId, otp.trim());
      setNotice(`Fulfilment group #${groupId} handed over.`);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Handover verification failed.');
    } finally {
      setBusy(false);
    }
  }

  async function saveWarehouseStock(e: FormEvent) {
    e.preventDefault();
    if (!stockSku.trim() || !stockLocId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await freshApi.upsertWarehouseStock({
        skuId: stockSku.trim(),
        locationId: Number(stockLocId),
        availableQty: Number(stockQty) || 0,
      });
      setNotice(`Warehouse stock updated for ${stockSku.trim()}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Stock upsert failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mana Fresh Vendor Operations"
        description="FSSAI compliance, Fresh catalog & pricing, processing batches & QC, deliveries, and picklists."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="min-h-[44px] w-32 font-mono"
              aria-label="Vendor ID context"
              placeholder="Vendor ID"
              value={vendorIdInput}
              onChange={(e) => setVendorIdInput(e.target.value)}
            />
            <Button variant="outline" className="min-h-[44px]" onClick={() => void load()} disabled={loading || busy}>
              Refresh
            </Button>
          </div>
        }
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      <LoadProblemsBanner problems={problems} onRetry={() => void load()} />
      {notice ? (
        <NotificationBanner variant="success" onDismiss={() => setNotice('')}>
          {notice}
        </NotificationBanner>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Staff Memberships" value={<span className="tabular-nums">{countOf(problems, memberships.length, 'your memberships')}</span>} />
        <StatCard
          label="Approved Capabilities"
          value={
            <span className="text-emerald-700 tabular-nums">
              {countOf(problems, capabilities.filter((c) => c.status === 'APPROVED').length, 'capabilities')}
            </span>
          }
        />
        <StatCard label="Active Deliveries" value={<span className="tabular-nums">{countOf(problems, deliveries.length, 'deliveries')}</span>} />
        <StatCard label="Picklists" value={<span className="tabular-nums">{countOf(problems, picklists.length, 'picklists')}</span>} />
      </div>

      <div role="tablist" aria-label="Mana Fresh sections" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {(
          [
            ['overview', 'Summary & Capabilities'],
            ['onboarding', 'Catalog, Pricing & Bank'],
            ['production', `Batches & QC (${batches.length})`],
            ['fulfilment', `Deliveries (${deliveries.length}) & Stock`],
            ['settlements', `Picklists & Settlements (${settlements.length})`],
          ] as const
        ).map(([key, label]) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(key)}
              className={`vendor-tab-btn px-3.5 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                active
                  ? 'bg-[var(--primary)] text-white shadow-xs'
                  : 'border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card>
          <CardContent className="grid min-h-40 place-items-center p-6">
            <Spinner label="Loading Fresh vendor workspace" />
          </CardContent>
        </Card>
      ) : tab === 'overview' ? (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Apply for Fresh Capability</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form className="space-y-4" onSubmit={(e) => void applyCapability(e)}>
                <div className="space-y-1.5">
                  <Label htmlFor="fresh-cap-type">Capability type</Label>
                  <Select id="fresh-cap-type" className="min-h-[44px]" value={capType} onChange={(e) => setCapType(e.target.value)}>
                    {CAPABILITY_TYPES.map((c) => (
                      <option key={c} value={c}>
                        {humanizeEnum(c)}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fresh-fssai">FSSAI license number</Label>
                  <Input
                    id="fresh-fssai"
                    className="min-h-[44px] font-mono"
                    placeholder="14-digit FSSAI number"
                    value={fssai}
                    onChange={(e) => setFssai(e.target.value)}
                  />
                </div>
                <Button className="min-h-[44px]" type="submit" loading={busy} disabled={!resolvedVendorId}>
                  Submit capability application
                </Button>
              </form>
              {capabilities.length > 0 ? (
                <div className="space-y-2 border-t border-[var(--border)] pt-4 text-sm">
                  {capabilities.map((c) => (
                    <div key={c.id} className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3">
                      <span className="font-medium">{humanizeEnum(c.capabilityType)}</span>
                      <Badge variant={statusBadgeVariant(c.status)}>{humanizeEnum(c.status)}</Badge>
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Compliance Documents ({documents.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <form className="space-y-4" onSubmit={(e) => void uploadDocument(e)}>
                <div className="space-y-1.5">
                  <Label htmlFor="fresh-doc-type">Document type</Label>
                  <Select id="fresh-doc-type" className="min-h-[44px]" value={docType} onChange={(e) => setDocType(e.target.value)}>
                    <option value="FSSAI_LICENSE">FSSAI License</option>
                    <option value="HYGIENE_CERTIFICATE">Hygiene Certificate</option>
                    <option value="COLD_CHAIN_CERT">Cold Chain Certificate</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="fresh-doc-url">Document URL (S3 / CDN)</Label>
                  <Input
                    id="fresh-doc-url"
                    type="url"
                    className="min-h-[44px]"
                    placeholder="https://…"
                    value={docUrl}
                    onChange={(e) => setDocUrl(e.target.value)}
                  />
                </div>
                <Button className="min-h-[44px]" type="submit" loading={busy} disabled={!resolvedVendorId || !docUrl.trim()}>
                  Upload Document
                </Button>
              </form>
              {documents.length > 0 ? (
                <div className="space-y-2 border-t border-[var(--border)] pt-4 text-sm">
                  {documents.map((d) => (
                    <div key={d.id} className="flex items-center justify-between rounded-lg border border-[var(--border)] p-3">
                      <span className="font-medium">{humanizeEnum(d.documentType)}</span>
                      <Badge variant={statusBadgeVariant(d.verificationStatus)}>{humanizeEnum(d.verificationStatus)}</Badge>
                    </div>
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>
        </div>
      ) : tab === 'onboarding' ? (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">CSV Catalog &amp; WhatsApp Parser</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="fresh-csv">CSV catalog rows</Label>
                <Textarea
                  id="fresh-csv"
                  rows={5}
                  className="font-mono text-xs"
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                />
              </div>
              <Button className="min-h-[44px]" disabled={busy || !resolvedVendorId} onClick={() => void importCsv()}>
                Import CSV catalog
              </Button>

              <div className="space-y-1.5 border-t border-[var(--border)] pt-4">
                <Label htmlFor="fresh-wa">WhatsApp photo-caption parser</Label>
                <Textarea
                  id="fresh-wa"
                  rows={3}
                  placeholder="Fresh Tomato ₹40/kg 50kg"
                  value={waCaption}
                  onChange={(e) => setWaCaption(e.target.value)}
                />
              </div>
              <Button variant="outline" className="min-h-[44px]" disabled={busy || !resolvedVendorId} onClick={() => void importWhatsApp()}>
                Parse &amp; List
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Pricing Simulator &amp; Payout Bank</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <form className="space-y-3" onSubmit={(e) => void simulatePrice(e)}>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="sim-prod-id">Product ID</Label>
                    <Input
                      id="sim-prod-id"
                      className="min-h-[44px] font-mono"
                      type="number"
                      placeholder="Product ID"
                      value={simProductId}
                      onChange={(e) => setSimProductId(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sim-cost">Vendor cost (₹)</Label>
                    <Input
                      id="sim-cost"
                      className="min-h-[44px] font-mono tabular-nums"
                      type="number"
                      placeholder="Cost ₹"
                      value={simCost}
                      onChange={(e) => setSimCost(e.target.value)}
                    />
                  </div>
                </div>
                <Button variant="outline" className="min-h-[44px]" type="submit" disabled={busy}>
                  Simulate pricing
                </Button>
              </form>
              {simResult ? (
                <pre className="overflow-x-auto rounded-lg border border-[var(--border)] bg-[var(--muted)]/50 p-3 font-mono text-xs">
                  {JSON.stringify(simResult, null, 2)}
                </pre>
              ) : null}

              <form className="space-y-3 border-t border-[var(--border)] pt-4" onSubmit={(e) => void saveBank(e)}>
                <h3 className="font-heading text-sm font-semibold text-[var(--foreground)]">Payout Bank Account</h3>
                <div className="space-y-1.5">
                  <Label htmlFor="bank-holder">Account holder name</Label>
                  <Input id="bank-holder" className="min-h-[44px]" value={bankHolder} onChange={(e) => setBankHolder(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="bank-name">Bank name</Label>
                  <Input id="bank-name" className="min-h-[44px]" value={bankName} onChange={(e) => setBankName(e.target.value)} />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="bank-acct">Account number</Label>
                    <Input id="bank-acct" className="min-h-[44px] font-mono" value={bankAccount} onChange={(e) => setBankAccount(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="bank-ifsc">IFSC code</Label>
                    <Input id="bank-ifsc" className="min-h-[44px] font-mono uppercase" value={bankIfsc} onChange={(e) => setBankIfsc(e.target.value)} />
                  </div>
                </div>
                <Button variant="danger" className="min-h-[44px]" type="submit" loading={busy} disabled={!resolvedVendorId}>
                  Save Bank Details
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      ) : tab === 'production' ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Start Processing / Kitchen Batch</CardTitle>
            </CardHeader>
            <CardContent>
              <form className="grid gap-4 sm:grid-cols-3 sm:items-end" onSubmit={(e) => void createBatch(e)}>
                <div className="space-y-1.5">
                  <Label htmlFor="batch-prod-id">Product ID (optional)</Label>
                  <Input
                    id="batch-prod-id"
                    className="min-h-[44px] font-mono"
                    type="number"
                    value={batchProductId}
                    onChange={(e) => setBatchProductId(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="batch-qty">Raw input quantity</Label>
                  <Input
                    id="batch-qty"
                    className="min-h-[44px] font-mono tabular-nums"
                    type="number"
                    value={batchQty}
                    onChange={(e) => setBatchQty(e.target.value)}
                  />
                </div>
                <Button className="min-h-[44px]" type="submit" loading={busy} disabled={!resolvedVendorId}>
                  Create Batch
                </Button>
              </form>
            </CardContent>
          </Card>

          {batches.length === 0 ? (
            <EmptyState title="No production batches" description="Created kitchen/processing batches appear here." />
          ) : (
            <div className="space-y-3">
              {batches.map((b) => (
                <Card key={b.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
                    <div>
                      <div className="font-mono font-semibold text-[var(--foreground)]">
                        {b.batchNumber} {b.productName ? `· ${b.productName}` : ''}
                      </div>
                      <div className="text-xs text-[var(--muted-foreground)] tabular-nums">
                        Input: {b.rawMaterialInputQty ?? '—'} · Yield: {b.yieldPercent ?? '—'}%
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusBadgeVariant(b.status)}>{humanizeEnum(b.status)}</Badge>
                      {b.status !== 'RELEASED' ? (
                        <>
                          <Button size="sm" className="min-h-[44px]" disabled={busy} onClick={() => void releaseBatch(b.id, 'APPROVED')}>
                            Approve QC
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            className="min-h-[44px]"
                            disabled={busy}
                            onClick={() => void releaseBatch(b.id, 'QUARANTINED')}
                          >
                            Quarantine
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'fulfilment' ? (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Update Warehouse / Location Stock</CardTitle>
            </CardHeader>
            <CardContent>
              <form className="grid gap-4 sm:grid-cols-4 sm:items-end" onSubmit={(e) => void saveWarehouseStock(e)}>
                <div className="space-y-1.5">
                  <Label htmlFor="stock-sku">SKU *</Label>
                  <Input id="stock-sku" className="min-h-[44px] font-mono" value={stockSku} onChange={(e) => setStockSku(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="stock-loc">Location *</Label>
                  <Select id="stock-loc" className="min-h-[44px]" value={stockLocId} onChange={(e) => setStockLocId(e.target.value)}>
                    <option value="">Select location</option>
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name} ({l.locationType})
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="stock-qty">Available qty</Label>
                  <Input
                    id="stock-qty"
                    className="min-h-[44px] font-mono tabular-nums"
                    type="number"
                    value={stockQty}
                    onChange={(e) => setStockQty(e.target.value)}
                  />
                </div>
                <Button className="min-h-[44px]" type="submit" loading={busy}>
                  Upsert Stock
                </Button>
              </form>
            </CardContent>
          </Card>

          {deliveries.length === 0 ? (
            <EmptyState title="No Fresh deliveries today" description="Assigned customer deliveries for your vendor staff account appear here." />
          ) : (
            <div className="space-y-3">
              <div className="flex justify-end">
                <Button
                  variant="outline"
                  className="min-h-[44px]"
                  onClick={() => {
                    const res = openPrintWindow(buildFreshDeliverySheetHtml(deliveries));
                    if (!res.ok) setError(res.message);
                    else setNotice(res.message);
                  }}
                >
                  Print delivery sheet
                </Button>
              </div>
              {deliveries.map((d) => (
                <Card key={d.groupId}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5 text-sm">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-[var(--foreground)]">{d.orderNumber}</span>
                        <span className="font-semibold text-[var(--foreground)]">· {d.customerName || 'Resident'}</span>
                        {d.cashToCollect != null ? (
                          <Badge variant="warning" className="font-mono tabular-nums">
                            Collect COD {formatInr(d.cashToCollect)}
                          </Badge>
                        ) : null}
                      </div>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {d.address} · Slot {d.slot} · Items: {d.items}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusBadgeVariant(d.status)}>{humanizeEnum(d.status)}</Badge>
                      {d.status !== 'DELIVERED' ? (
                        <>
                          <Input
                            className="min-h-[44px] w-28 font-mono"
                            placeholder="6-digit OTP"
                            aria-label={`Delivery OTP for ${d.orderNumber}`}
                            value={otpMap[d.groupId] ?? ''}
                            onChange={(e) => setOtpMap((m) => ({ ...m, [d.groupId]: e.target.value }))}
                          />
                          <Button className="min-h-[44px]" disabled={busy} onClick={() => void verifyHandover(d.groupId)}>
                            Verify Handover
                          </Button>
                        </>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="text-lg">Fresh Picklists ({picklists.length})</CardTitle>
              {picklists.length > 0 ? (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const res = openPrintWindow(buildFreshPicklistPrintHtml(picklists));
                    if (!res.ok) setError(res.message);
                    else setNotice(res.message);
                  }}
                >
                  Print picklists
                </Button>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              {picklists.length === 0 ? (
                <EmptyState title="No picklists generated yet" description="Daily packing manifests appear here." />
              ) : (
                picklists.map((p) => (
                  <div key={p.id} className="rounded-lg border border-[var(--border)] p-3.5">
                    <div className="flex items-center justify-between font-medium">
                      <span className="font-mono font-semibold">{p.picklistRef}</span>
                      <Badge variant={statusBadgeVariant(p.status)}>{humanizeEnum(p.status)}</Badge>
                    </div>
                    <div className="mt-1 text-xs text-[var(--muted-foreground)] tabular-nums">
                      {p.manifestDate} · {p.totalOrders} orders · {p.totalItems} items
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Fresh Weekly Settlements ({settlements.length})</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              {settlements.length === 0 ? (
                <EmptyState title="No Fresh settlement batches yet" description="Weekly Fresh payouts appear here." />
              ) : (
                settlements.map((s, idx) => (
                  <div key={idx} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--border)] p-3.5">
                    <span className="font-mono font-semibold">{String(s.settlementReference || `#${idx + 1}`)}</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                        {formatInr(Number(s.netPayableAmount ?? 0))}
                      </span>
                      <Badge variant={statusBadgeVariant(String(s.status || 'PENDING'))}>
                        {humanizeEnum(String(s.status || 'PENDING'))}
                      </Badge>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
