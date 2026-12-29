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
import { Badge, Button, Card, CardContent, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';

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

  const [csvText, setCsvText] = useState('name,category,freshCategory,sku,packSize,unitPrice,costPrice\nFresh Tomato,Fresh Produce,VEGETABLES,FRSH-TOM-1KG,1 kg,45,35');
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

  useEffect(() => { void load(); }, [load]);

  async function applyCapability(e: FormEvent) {
    e.preventDefault();
    if (!resolvedVendorId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await freshApi.applyVendorCapability({
        vendorId: resolvedVendorId,
        capabilityType: capType,
        fssaiLicenseNumber: fssai.trim() || undefined,
        coldStorageAvailable: true,
      });
      setNotice('Capability application submitted for platform review.');
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Capability request failed.'); }
    finally { setBusy(false); }
  }

  async function uploadDocument(e: FormEvent) {
    e.preventDefault();
    if (!resolvedVendorId || !docUrl.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await freshApi.uploadVendorDocument({ vendorId: resolvedVendorId, documentType: docType, fileUrl: docUrl.trim() });
      setDocUrl('');
      setNotice('Compliance document uploaded.');
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Document upload failed.'); }
    finally { setBusy(false); }
  }

  async function saveBank(e: FormEvent) {
    e.preventDefault();
    if (!resolvedVendorId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await freshApi.saveVendorBankDetails({
        vendorId: resolvedVendorId,
        bankAccountNumber: bankAccount,
        bankIfsc,
        bankAccountHolder: bankHolder,
        bankName,
      });
      setNotice('Fresh payout bank details saved.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Bank details save failed.'); }
    finally { setBusy(false); }
  }

  async function importCsv() {
    if (!resolvedVendorId || !csvText.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const imported = await freshApi.importCatalogCsv(resolvedVendorId, csvText);
      setNotice(`Imported ${imported.length} Fresh SKUs from CSV.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'CSV import failed.'); }
    finally { setBusy(false); }
  }

  async function importWhatsApp() {
    if (!resolvedVendorId || !waCaption.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const created = await freshApi.ingestWhatsAppListing({ vendorId: resolvedVendorId, caption: waCaption });
      setWaCaption('');
      setNotice(`Created ${created.length} Fresh listings from WhatsApp caption.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'WhatsApp listing parse failed.'); }
    finally { setBusy(false); }
  }

  async function simulatePrice(e: FormEvent) {
    e.preventDefault();
    if (!simProductId || !simCost) return;
    setBusy(true); setError('');
    try {
      setSimResult(await freshApi.simulatePricing({ vendorProductId: Number(simProductId), vendorCostPrice: Number(simCost) }));
      setNotice('Pricing simulated and queued for approval.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Pricing simulation failed.'); }
    finally { setBusy(false); }
  }

  async function createBatch(e: FormEvent) {
    e.preventDefault();
    if (!resolvedVendorId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await freshApi.createProcessingBatch({
        vendorId: resolvedVendorId,
        vendorProductId: batchProductId ? Number(batchProductId) : undefined,
        rawMaterialInputQty: Number(batchQty) || 10,
      });
      setNotice('Production batch created.');
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Batch creation failed.'); }
    finally { setBusy(false); }
  }

  async function releaseBatch(batchId: number, decision: 'APPROVED' | 'QUARANTINED') {
    setBusy(true); setError(''); setNotice('');
    try {
      await freshApi.releaseProcessingBatch(batchId, { releaseDecision: decision, temperatureVerifiedCelsius: 4 });
      setNotice(`Batch #${batchId} marked ${decision}.`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Batch release failed.'); }
    finally { setBusy(false); }
  }

  async function verifyHandover(groupId: number) {
    const otp = otpMap[groupId] ?? '';
    if (!otp.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await freshApi.verifyDeliveryHandover(groupId, otp.trim());
      setNotice(`Fulfilment group #${groupId} handed over.`);
      await load();
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Handover verification failed.'); }
    finally { setBusy(false); }
  }

  async function saveWarehouseStock(e: FormEvent) {
    e.preventDefault();
    if (!stockSku.trim() || !stockLocId) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await freshApi.upsertWarehouseStock({
        skuId: stockSku.trim(),
        locationId: Number(stockLocId),
        availableQty: Number(stockQty) || 0,
      });
      setNotice(`Warehouse stock updated for ${stockSku.trim()}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Stock upsert failed.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mana Fresh Vendor Operations"
        description="Fresh capabilities, CSV/WhatsApp catalog onboarding, kitchen production & QC release, picklists, doorstep handover, and Fresh settlements."
        actions={(
          <div className="flex items-center gap-2">
            <Input className="w-28" placeholder="Vendor ID" value={vendorIdInput} onChange={(e) => setVendorIdInput(e.target.value)} />
            <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>
          </div>
        )}
      />

      <div className="flex flex-wrap gap-2">
        {([
          ['overview', 'Summary & Capabilities'],
          ['onboarding', 'Catalog, Pricing & Bank'],
          ['production', `Batches & QC (${batches.length})`],
          ['fulfilment', `Deliveries (${deliveries.length}) & Stock`],
          ['settlements', `Picklists & Settlements (${settlements.length})`],
        ] as const).map(([key, label]) => (
          <Button key={key} size="sm" variant={tab === key ? 'primary' : 'outline'} onClick={() => setTab(key)}>
            {label}
          </Button>
        ))}
      </div>

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void load()} />}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading Fresh vendor workspace" /></div> : tab === 'overview' ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Staff Memberships" value={countOf(problems, memberships.length, 'your memberships')} />
            <StatCard label="Approved Capabilities" value={countOf(problems, capabilities.filter((c) => c.status === 'APPROVED').length, 'capabilities')} />
            <StatCard label="Active Deliveries" value={countOf(problems, deliveries.length, 'deliveries')} />
            <StatCard label="Fresh Picklists" value={countOf(problems, picklists.length, 'picklists')} />
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <Card><CardContent className="space-y-3 p-5">
              <h2 className="font-semibold">Apply for Fresh Capability</h2>
              <form className="space-y-2" onSubmit={(e) => void applyCapability(e)}>
                <select className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm" value={capType} onChange={(e) => setCapType(e.target.value)}>
                  {CAPABILITY_TYPES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
                <Input placeholder="FSSAI License Number" value={fssai} onChange={(e) => setFssai(e.target.value)} />
                <Button size="sm" type="submit" disabled={busy || !resolvedVendorId}>Apply Capability</Button>
              </form>
              <div className="space-y-1.5 pt-2 text-sm">
                {capabilities.map((c) => (
                  <div key={c.id} className="flex justify-between rounded border p-2">
                    <span>{c.capabilityType}</span>
                    <Badge variant={c.status === 'APPROVED' ? 'success' : 'warning'}>{c.status}</Badge>
                  </div>
                ))}
              </div>
            </CardContent></Card>

            <Card><CardContent className="space-y-3 p-5">
              <h2 className="font-semibold">Compliance Documents ({documents.length})</h2>
              <form className="space-y-2" onSubmit={(e) => void uploadDocument(e)}>
                <select className="w-full rounded border border-slate-300 bg-white px-3 py-2 text-sm" value={docType} onChange={(e) => setDocType(e.target.value)}>
                  <option value="FSSAI_LICENSE">FSSAI License</option>
                  <option value="HYGIENE_CERTIFICATE">Hygiene Certificate</option>
                  <option value="COLD_CHAIN_CERT">Cold Chain Certificate</option>
                </select>
                <Input placeholder="Document URL (S3 / CDN)" value={docUrl} onChange={(e) => setDocUrl(e.target.value)} />
                <Button size="sm" type="submit" disabled={busy || !resolvedVendorId}>Upload Document</Button>
              </form>
              <div className="space-y-1.5 pt-2 text-sm">
                {documents.map((d) => (
                  <div key={d.id} className="flex justify-between rounded border p-2">
                    <span>{d.documentType}</span>
                    <Badge variant={d.verificationStatus === 'VERIFIED' ? 'success' : 'warning'}>{d.verificationStatus}</Badge>
                  </div>
                ))}
              </div>
            </CardContent></Card>
          </div>
        </div>
      ) : tab === 'onboarding' ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">CSV Catalog Onboarding</h2>
            <textarea className="min-h-28 w-full rounded border border-slate-300 p-2 text-xs font-mono" value={csvText} onChange={(e) => setCsvText(e.target.value)} />
            <Button size="sm" disabled={busy || !resolvedVendorId} onClick={() => void importCsv()}>Import CSV Rows</Button>
            <h3 className="pt-3 text-sm font-semibold">WhatsApp Photo-Caption Parser</h3>
            <textarea className="min-h-20 w-full rounded border border-slate-300 p-2 text-sm" placeholder="Fresh Tomato ₹40/kg 50kg" value={waCaption} onChange={(e) => setWaCaption(e.target.value)} />
            <Button size="sm" variant="outline" disabled={busy || !resolvedVendorId} onClick={() => void importWhatsApp()}>Parse & List</Button>
          </CardContent></Card>

          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Pricing Simulator</h2>
            <form className="flex flex-wrap gap-2" onSubmit={(e) => void simulatePrice(e)}>
              <Input className="w-32" type="number" placeholder="Product ID" value={simProductId} onChange={(e) => setSimProductId(e.target.value)} />
              <Input className="w-36" type="number" placeholder="Vendor Cost ₹" value={simCost} onChange={(e) => setSimCost(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy}>Simulate</Button>
            </form>
            {simResult ? <pre className="rounded bg-slate-50 p-2 text-xs">{JSON.stringify(simResult, null, 2)}</pre> : null}

            <h2 className="pt-3 font-semibold">Payout Bank Account</h2>
            <form className="grid gap-2" onSubmit={(e) => void saveBank(e)}>
              <Input placeholder="Account holder name" value={bankHolder} onChange={(e) => setBankHolder(e.target.value)} />
              <Input placeholder="Bank name" value={bankName} onChange={(e) => setBankName(e.target.value)} />
              <Input placeholder="Account number" value={bankAccount} onChange={(e) => setBankAccount(e.target.value)} />
              <Input placeholder="IFSC code" value={bankIfsc} onChange={(e) => setBankIfsc(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy || !resolvedVendorId}>Save Bank Details</Button>
            </form>
          </CardContent></Card>
        </div>
      ) : tab === 'production' ? (
        <div className="space-y-4">
          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Start Processing / Kitchen Batch</h2>
            <form className="flex flex-wrap gap-2" onSubmit={(e) => void createBatch(e)}>
              <Input className="w-36" type="number" placeholder="Product ID (opt)" value={batchProductId} onChange={(e) => setBatchProductId(e.target.value)} />
              <Input className="w-36" type="number" placeholder="Raw Input Qty" value={batchQty} onChange={(e) => setBatchQty(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy || !resolvedVendorId}>Create Batch</Button>
            </form>
          </CardContent></Card>
          {batches.length === 0 ? <EmptyState title="No production batches" description="Created kitchen/processing batches appear here." /> : (
            <div className="grid gap-3">
              {batches.map((b) => (
                <Card key={b.id}><CardContent className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                  <div>
                    <div className="font-semibold">{b.batchNumber} {b.productName ? `· ${b.productName}` : ''}</div>
                    <div className="text-xs text-slate-500">Input: {b.rawMaterialInputQty ?? '—'} · Yield: {b.yieldPercent ?? '—'}%</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge>{b.status}</Badge>
                    {b.status !== 'RELEASED' ? (
                      <>
                        <Button size="sm" disabled={busy} onClick={() => void releaseBatch(b.id, 'APPROVED')}>Approve QC</Button>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void releaseBatch(b.id, 'QUARANTINED')}>Quarantine</Button>
                      </>
                    ) : null}
                  </div>
                </CardContent></Card>
              ))}
            </div>
          )}
        </div>
      ) : tab === 'fulfilment' ? (
        <div className="space-y-4">
          <Card><CardContent className="space-y-3 p-5">
            <h2 className="font-semibold">Update Warehouse / Location Stock</h2>
            <form className="flex flex-wrap gap-2" onSubmit={(e) => void saveWarehouseStock(e)}>
              <Input className="w-40" placeholder="SKU" value={stockSku} onChange={(e) => setStockSku(e.target.value)} />
              <select className="rounded border border-slate-300 bg-white px-3 py-1.5 text-sm" value={stockLocId} onChange={(e) => setStockLocId(e.target.value)}>
                <option value="">Select location</option>
                {locations.map((l) => <option key={l.id} value={l.id}>{l.name} ({l.locationType})</option>)}
              </select>
              <Input className="w-28" type="number" placeholder="Available qty" value={stockQty} onChange={(e) => setStockQty(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy}>Upsert Stock</Button>
            </form>
          </CardContent></Card>

          {deliveries.length === 0 ? <EmptyState title="No Fresh deliveries today" description="Assigned customer deliveries for your vendor staff account appear here." /> : (
            <div className="grid gap-3">
              {deliveries.map((d) => (
                <Card key={d.groupId}><CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <div>
                    <div className="font-semibold">{d.orderNumber} · {d.customerName || 'Resident'}</div>
                    <div className="text-xs text-slate-500">{d.address} · Slot {d.slot} · Items: {d.items}</div>
                    {d.cashToCollect != null ? <Badge variant="warning">Collect COD ₹{d.cashToCollect}</Badge> : null}
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge>{d.status}</Badge>
                    {d.status !== 'DELIVERED' ? (
                      <>
                        <Input className="w-28" placeholder="6-digit OTP" value={otpMap[d.groupId] ?? ''} onChange={(e) => setOtpMap((m) => ({ ...m, [d.groupId]: e.target.value }))} />
                        <Button size="sm" disabled={busy} onClick={() => void verifyHandover(d.groupId)}>Verify Handover</Button>
                      </>
                    ) : null}
                  </div>
                </CardContent></Card>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card><CardContent className="space-y-2 p-5 text-sm">
            <h2 className="font-semibold">Fresh Picklists ({picklists.length})</h2>
            {picklists.length === 0 ? <p className="text-slate-500">No picklists generated yet.</p> : picklists.map((p) => (
              <div key={p.id} className="rounded border p-2.5">
                <div className="flex justify-between font-medium"><span>{p.picklistRef}</span><Badge>{p.status}</Badge></div>
                <div className="text-xs text-slate-500">{p.manifestDate} · {p.totalOrders} orders · {p.totalItems} items</div>
              </div>
            ))}
          </CardContent></Card>
          <Card><CardContent className="space-y-2 p-5 text-sm">
            <h2 className="font-semibold">Fresh Weekly Settlements ({settlements.length})</h2>
            {settlements.length === 0 ? <p className="text-slate-500">No Fresh settlement batches yet.</p> : settlements.map((s, idx) => (
              <div key={idx} className="flex justify-between rounded border p-2.5">
                <span>{String(s.settlementReference || `#${idx + 1}`)}</span>
                <span>Net ₹{String(s.netPayableAmount ?? 0)} ({String(s.status || 'PENDING')})</span>
              </div>
            ))}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
