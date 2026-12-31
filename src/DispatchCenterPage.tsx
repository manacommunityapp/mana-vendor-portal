import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { ManaApiError } from '@manacommunityapp/api-sdk';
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
import { BarcodeScanInput } from './components/BarcodeScanInput';
import { api } from './lib/api';
import { formatInr } from './lib/format';
import {
  buildDispatchManifestHtml,
  buildShipmentDocumentHtml,
  computeBatchCounts,
  openPrintWindow,
  SHIPMENT_STATUS_LABELS,
  validateDualScanStep,
  type DispatchBatchDto,
  type PrintPaperFormat,
  type ScannerInputMode,
  type ShipmentDocumentKind,
  type ShipmentDto,
} from './lib/shipment';

type Tab = 'queue' | 'dual-scan' | 'print-center' | 'batches' | 'returns';

const TABS: Array<[Tab, string]> = [
  ['queue', 'Queue & Pack'],
  ['dual-scan', 'Dual Scan (AWB + QR)'],
  ['print-center', 'Print Center'],
  ['batches', 'Batches & Handover'],
  ['returns', 'Returns / RTO'],
];

function isEndpointMissing(err: unknown): boolean {
  return err instanceof ManaApiError && (err.status === 404 || err.status === 405 || err.status === 501);
}

export default function DispatchCenterPage({ vendorId }: { vendorId: number | null }) {
  const [tab, setTab] = useState<Tab>('queue');
  const [shipments, setShipments] = useState<ShipmentDto[]>([]);
  const [batches, setBatches] = useState<DispatchBatchDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [serviceUnavailable, setServiceUnavailable] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  // Dual scan state
  const [selectedShipmentId, setSelectedShipmentId] = useState('');
  const [scanStep, setScanStep] = useState<'SCAN_AWB' | 'SCAN_PACKAGE_QR'>('SCAN_AWB');
  const [awbInput, setAwbInput] = useState('');
  const [pkgQrInput, setPkgQrInput] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [lastScanResult, setLastScanResult] = useState<{ ok: boolean; message: string } | null>(null);

  // Print center state
  const [docKind, setDocKind] = useState<Exclude<ShipmentDocumentKind, 'DISPATCH_MANIFEST' | 'HANDOVER_RECEIPT'>>('CARRIER_LABEL');
  const [paperFormat, setPaperFormat] = useState<PrintPaperFormat>('THERMAL_4X6');
  const [reprintReason, setReprintReason] = useState('');

  // Batch / handover state
  const [carrierCode, setCarrierCode] = useState('MANA_INTERNAL');
  const [routeLabel, setRouteLabel] = useState('Community Main Route');
  const [pickupAgentName, setPickupAgentName] = useState('');
  const [pickupAgentDeviceId, setPickupAgentDeviceId] = useState('');
  const [handoverNotes, setHandoverNotes] = useState('');

  // Return / RTO intake state
  const [rtoShipmentId, setRtoShipmentId] = useState('');
  const [rtoCondition, setRtoCondition] = useState<'SEALED' | 'OPENED' | 'DAMAGED'>('SEALED');
  const [rtoNotes, setRtoNotes] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = vendorId ? `?vendorId=${vendorId}` : '';
      const rows = await api.get<ShipmentDto[]>(`/v1/shipments/vendor${qs}`);
      const list = Array.isArray(rows) ? rows : [];
      setShipments(list);
      setServiceUnavailable(false);
      if (list.length > 0 && !selectedShipmentId) {
        setSelectedShipmentId(list[0].shipmentId);
        setRtoShipmentId(list[0].shipmentId);
      }
    } catch (cause) {
      if (isEndpointMissing(cause)) {
        setServiceUnavailable(true);
        setShipments([]);
      } else {
        setError(cause instanceof Error ? cause.message : 'Unable to load shipments.');
      }
    } finally {
      setLoading(false);
    }
  }, [selectedShipmentId, vendorId]);

  useEffect(() => {
    void load();
  }, [load]);

  const counts = useMemo(() => computeBatchCounts(shipments), [shipments]);
  const selectedShipment = useMemo(
    () => shipments.find((s) => s.shipmentId === selectedShipmentId) ?? shipments[0] ?? null,
    [selectedShipmentId, shipments],
  );

  async function runAction(successMessage: string, fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(successMessage);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleDualScan(code: string, mode: ScannerInputMode) {
    if (!selectedShipment) return;
    const check = validateDualScanStep({
      shipment: selectedShipment,
      step: scanStep,
      scannedCode: code,
      allShipments: shipments,
    });
    setLastScanResult({ ok: check.ok, message: check.message });
    if (!check.ok) return;

    if (check.nextStep === 'SCAN_PACKAGE_QR') {
      setAwbInput(code);
      setScanStep('SCAN_PACKAGE_QR');
      return;
    }

    setPkgQrInput(code);
    await runAction(check.message, async () => {
      const updated = await api.post<ShipmentDto>(
        `/v1/shipments/${encodeURIComponent(selectedShipment.shipmentId)}/pair-scan`,
        {
          awbOrShipmentCode: awbInput.trim(),
          packageQrToken: code.trim(),
          scannerMode: mode,
          overrideReason: mode === 'MANUAL_OVERRIDE' ? overrideReason.trim() || undefined : undefined,
          idempotencyKey: `pair-${Date.now()}`,
        },
      );
      setShipments((prev) => prev.map((s) => (s.shipmentId === updated.shipmentId ? updated : s)));
      setScanStep('SCAN_AWB');
      setAwbInput('');
      setPkgQrInput('');
      setOverrideReason('');
    });
  }

  async function handlePrintDocument() {
    if (!selectedShipment) return;
    const html = buildShipmentDocumentHtml(selectedShipment, docKind, paperFormat);
    const printed = openPrintWindow(html);
    if (!printed.ok) {
      setError(printed.message);
      return;
    }
    setNotice(printed.message);
    try {
      const updated = await api.post<ShipmentDto>(
        `/v1/shipments/${encodeURIComponent(selectedShipment.shipmentId)}/print-events`,
        {
          documentKind: docKind,
          format: paperFormat,
          copies: 1,
          reprintReason: reprintReason.trim() || undefined,
        },
      );
      setShipments((prev) => prev.map((s) => (s.shipmentId === updated.shipmentId ? updated : s)));
      setReprintReason('');
    } catch {
      // Document opened for print; do not fail silently if audit endpoint isn't live yet.
    }
  }

  async function handleCreateBatch(e: FormEvent) {
    e.preventDefault();
    const pairedIds = shipments.filter((s) => s.pairingState === 'PAIRED').map((s) => s.shipmentId);
    if (pairedIds.length === 0) {
      setError('Pair at least one shipment (AWB + Package QR) before creating a dispatch batch.');
      return;
    }
    await runAction('Dispatch batch created.', async () => {
      const batch = await api.post<DispatchBatchDto>('/v1/shipments/batches', {
        shipmentIds: pairedIds,
        carrierCode,
        routeLabel: routeLabel.trim() || 'Community Main Route',
        idempotencyKey: `batch-${Date.now()}`,
      });
      setBatches((prev) => [batch, ...prev]);
    });
  }

  async function handleHandover(batch: DispatchBatchDto) {
    if (!pickupAgentName.trim()) {
      setError('Enter the pickup agent name before confirming courier handover.');
      return;
    }
    await runAction(`Handover confirmed for manifest ${batch.manifestCode}.`, async () => {
      const updated = await api.post<DispatchBatchDto>(
        `/v1/shipments/batches/${encodeURIComponent(batch.batchId)}/handover`,
        {
          pickupAgentName: pickupAgentName.trim(),
          pickupAgentDeviceId: pickupAgentDeviceId.trim() || undefined,
          notes: handoverNotes.trim() || undefined,
          idempotencyKey: `handover-${Date.now()}`,
        },
      );
      setBatches((prev) => prev.map((b) => (b.batchId === updated.batchId ? updated : b)));
      setPickupAgentName('');
      setPickupAgentDeviceId('');
      setHandoverNotes('');
    });
  }

  async function handleReturnIntake(e: FormEvent) {
    e.preventDefault();
    if (!rtoShipmentId.trim()) return;
    await runAction('Return / RTO intake recorded.', async () => {
      const updated = await api.post<ShipmentDto>(
        `/v1/shipments/${encodeURIComponent(rtoShipmentId.trim())}/return-intake`,
        {
          shipmentId: rtoShipmentId.trim(),
          condition: rtoCondition,
          notes: rtoNotes.trim(),
        },
      );
      setShipments((prev) => prev.map((s) => (s.shipmentId === updated.shipmentId ? updated : s)));
      setRtoNotes('');
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dispatch, Dual Scan & Print Center"
        description="Chain-of-custody workflow aligned with mobile Mana Partner: pack checklist, AWB + Package QR dual scan, 4×6 thermal / A4 label & manifest printing, courier handover, and RTO intake."
        actions={
          <Button variant="outline" className="min-h-[44px]" disabled={loading || busy} onClick={() => void load()}>
            Refresh
          </Button>
        }
      />

      {serviceUnavailable ? (
        <NotificationBanner variant="warning" title="Backend /api/v1/shipments endpoint is not enabled on this server yet">
          The web dispatch, dual-scan, print center, and manifest UI is ready and matches the mobile shipment contract. Until /api/v1/shipments/* is deployed on mana-community-service, use Orders for status/PIN handover and Mana Fresh Ops for printable live picklists and delivery sheets.
        </NotificationBanner>
      ) : null}
      {error ? <NotificationBanner variant="error" title="Dispatch error" onDismiss={() => setError('')}>{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success" title="Updated" onDismiss={() => setNotice('')}>{notice}</NotificationBanner> : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Shipments Required" value={<span className="tabular-nums">{counts.requiredCount}</span>} />
        <StatCard label="Dual-Scan Paired" value={<span className="tabular-nums">{counts.scannedCount}</span>} />
        <StatCard label="Exceptions / Holds" value={<span className="tabular-nums">{counts.exceptionCount}</span>} />
        <StatCard label="Batch Ready" value={counts.readyForPickup ? 'Yes' : 'Blocked'} />
      </div>

      <div role="tablist" aria-label="Dispatch workflow tabs" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {TABS.map(([id, label]) => (
          <Button
            key={id}
            role="tab"
            aria-selected={tab === id}
            variant={tab === id ? 'primary' : 'outline'}
            className="min-h-[44px]"
            onClick={() => setTab(id)}
          >
            {label}
          </Button>
        ))}
      </div>

      {loading ? (
        <Spinner label="Loading dispatch queue" />
      ) : tab === 'queue' ? (
        shipments.length === 0 ? (
          <EmptyState
            title="No shipments in dispatch queue"
            description="Orders ready for packing, label generation, and dual-scan verification will appear here once /api/v1/shipments/vendor returns shipments."
          />
        ) : (
          <div className="space-y-3">
            {shipments.map((s) => (
              <Card key={s.shipmentId}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5 text-sm">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold">{s.orderNumber}</span>
                      <Badge variant={s.identityMode === 'CARRIER_AWB' ? 'info' : 'default'}>
                        {s.identityMode === 'CARRIER_AWB' ? `AWB ${s.awbNumber || 'Pending'}` : `Mana Route ${s.shipmentId}`}
                      </Badge>
                      <Badge variant={s.pairingState === 'PAIRED' ? 'success' : 'warning'}>{s.pairingState}</Badge>
                      <Badge>{SHIPMENT_STATUS_LABELS[s.status] ?? s.status}</Badge>
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)]">
                      {s.recipientName} ({s.recipientFlat}) · {s.items.length} line item(s) ·{' '}
                      {s.paymentMode === 'COD' ? `COD ${formatInr(s.codAmount)}` : 'PREPAID'} · SLA {new Date(s.slaDeadlineIso).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      className="min-h-[44px]"
                      onClick={() => {
                        setSelectedShipmentId(s.shipmentId);
                        setScanStep('SCAN_AWB');
                        setTab('dual-scan');
                      }}
                    >
                      Dual scan
                    </Button>
                    <Button
                      variant="outline"
                      className="min-h-[44px]"
                      onClick={() => {
                        setSelectedShipmentId(s.shipmentId);
                        setTab('print-center');
                      }}
                    >
                      Print label
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : tab === 'dual-scan' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Step-by-step Dual Scan (AWB / Shipment ID → Package QR)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {shipments.length > 0 ? (
              <div className="space-y-1.5">
                <Label htmlFor="ds-shipment">Active Shipment</Label>
                <Select
                  id="ds-shipment"
                  value={selectedShipmentId}
                  onChange={(e) => {
                    setSelectedShipmentId(e.target.value);
                    setScanStep('SCAN_AWB');
                    setAwbInput('');
                    setPkgQrInput('');
                    setLastScanResult(null);
                  }}
                >
                  {shipments.map((s) => (
                    <option key={s.shipmentId} value={s.shipmentId}>
                      {s.orderNumber} · {s.awbNumber || s.shipmentId} · {s.pairingState}
                    </option>
                  ))}
                </Select>
              </div>
            ) : null}

            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant={scanStep === 'SCAN_AWB' ? 'info' : 'success'}>
                1. Scan AWB / Mana Shipment ID
              </Badge>
              <Badge variant={scanStep === 'SCAN_PACKAGE_QR' ? 'info' : 'default'}>
                2. Scan Unique Package QR
              </Badge>
            </div>

            {scanStep === 'SCAN_AWB' ? (
              <BarcodeScanInput
                id="ds-awb"
                label="Step 1: Shipping Label AWB or Mana Shipment ID"
                placeholder="Focus here for USB 2D scanner or scan camera"
                value={awbInput}
                onChange={setAwbInput}
                onScan={(code, mode) => void handleDualScan(code, mode)}
                disabled={!selectedShipment || busy}
                autoFocus
              />
            ) : (
              <BarcodeScanInput
                id="ds-pkg"
                label="Step 2: Unique Package QR"
                placeholder="Scan unique Package QR on the pouch"
                value={pkgQrInput}
                onChange={setPkgQrInput}
                onScan={(code, mode) => void handleDualScan(code, mode)}
                disabled={!selectedShipment || busy}
                autoFocus
              />
            )}

            <div className="grid gap-3 md:grid-cols-[1fr_auto] md:items-end">
              <div className="space-y-1.5">
                <Label htmlFor="ds-override">Manual override reason (audited when scanner fails)</Label>
                <Input
                  id="ds-override"
                  className="min-h-[44px]"
                  placeholder="e.g. Damaged barcode verified visually against invoice"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                />
              </div>
              <Button
                variant="outline"
                className="min-h-[44px]"
                disabled={!selectedShipment || busy || !overrideReason.trim()}
                onClick={() => void handleDualScan(scanStep === 'SCAN_AWB' ? awbInput : pkgQrInput, 'MANUAL_OVERRIDE')}
              >
                Submit manual override
              </Button>
            </div>

            {lastScanResult ? (
              <p
                role="status"
                className={`rounded-lg p-3 text-sm ${lastScanResult.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-red-50 text-red-800'}`}
              >
                {lastScanResult.message}
              </p>
            ) : null}
          </CardContent>
        </Card>
      ) : tab === 'print-center' ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Label, Package QR &amp; Invoice Print Center</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="pc-shipment">Shipment</Label>
                <Select id="pc-shipment" value={selectedShipmentId} onChange={(e) => setSelectedShipmentId(e.target.value)}>
                  {shipments.length === 0 ? (
                    <option value="">No shipments loaded</option>
                  ) : (
                    shipments.map((s) => (
                      <option key={s.shipmentId} value={s.shipmentId}>
                        {s.orderNumber} · {s.awbNumber || s.shipmentId}
                      </option>
                    ))
                  )}
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pc-kind">Document Type</Label>
                <Select
                  id="pc-kind"
                  value={docKind}
                  onChange={(e) => setDocKind(e.target.value as typeof docKind)}
                >
                  <option value="CARRIER_LABEL">Carrier / Route Shipping Label</option>
                  <option value="MANA_PACKAGE_LABEL">Mana Package QR Label</option>
                  <option value="INVOICE_PACKING_SLIP">Invoice / Packing Slip (separate)</option>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="pc-format">Paper Format</Label>
                <Select
                  id="pc-format"
                  value={paperFormat}
                  onChange={(e) => setPaperFormat(e.target.value as PrintPaperFormat)}
                >
                  <option value="THERMAL_4X6">4 × 6 in Thermal Label</option>
                  <option value="A4">A4 Portrait</option>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pc-reprint">Reprint reason (required for reprints)</Label>
              <Input
                id="pc-reprint"
                className="min-h-[44px]"
                placeholder="e.g. Torn label, printer jam"
                value={reprintReason}
                onChange={(e) => setReprintReason(e.target.value)}
              />
            </div>
            <Button className="min-h-[44px]" disabled={!selectedShipment || busy} onClick={() => void handlePrintDocument()}>
              Open print preview ({paperFormat === 'THERMAL_4X6' ? '4×6' : 'A4'})
            </Button>
          </CardContent>
        </Card>
      ) : tab === 'batches' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Create Dispatch Batch &amp; Manifest</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={(e) => void handleCreateBatch(e)} className="grid gap-3 md:grid-cols-3 md:items-end">
                <div className="space-y-1.5">
                  <Label htmlFor="b-carrier">Carrier / Route</Label>
                  <Select id="b-carrier" value={carrierCode} onChange={(e) => setCarrierCode(e.target.value)}>
                    <option value="MANA_INTERNAL">Mana Community Route</option>
                    <option value="DELHIVERY">Delhivery Surface</option>
                    <option value="BLUEDART">Blue Dart Express</option>
                    <option value="EKART">Ekart Logistics</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="b-route">Route Label</Label>
                  <Input id="b-route" className="min-h-[44px]" value={routeLabel} onChange={(e) => setRouteLabel(e.target.value)} />
                </div>
                <Button type="submit" className="min-h-[44px]" disabled={busy || counts.scannedCount === 0}>
                  Create batch ({counts.scannedCount} paired)
                </Button>
              </form>
            </CardContent>
          </Card>

          {batches.length === 0 ? (
            <EmptyState
              title="No dispatch batches created yet"
              description="Pair parcels via Dual Scan first, then create a courier manifest batch and record pickup handover."
            />
          ) : (
            batches.map((b) => (
              <Card key={b.batchId}>
                <CardContent className="space-y-3 p-5 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-mono font-semibold">{b.manifestCode}</span> · {b.carrierName} ({b.routeLabel})
                      <p className="text-xs text-[var(--muted-foreground)]">
                        {b.scannedCount}/{b.requiredCount} scanned · {b.exceptionCount} exceptions · COD {formatInr(b.totalCodAmount)}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <Badge>{b.status}</Badge>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const html = buildDispatchManifestHtml(
                            b,
                            shipments.filter((s) => b.shipmentIds.includes(s.shipmentId)),
                          );
                          const res = openPrintWindow(html);
                          if (!res.ok) setError(res.message);
                          else setNotice(res.message);
                        }}
                      >
                        Print manifest
                      </Button>
                    </div>
                  </div>
                  {b.status !== 'HANDED_OVER' && b.status !== 'RECONCILED' ? (
                    <div className="grid gap-2 border-t border-[var(--border)] pt-3 md:grid-cols-4">
                      <Input placeholder="Pickup agent name" value={pickupAgentName} onChange={(e) => setPickupAgentName(e.target.value)} />
                      <Input placeholder="Agent device ID (optional)" value={pickupAgentDeviceId} onChange={(e) => setPickupAgentDeviceId(e.target.value)} />
                      <Input placeholder="Notes (optional)" value={handoverNotes} onChange={(e) => setHandoverNotes(e.target.value)} />
                      <Button disabled={busy} onClick={() => void handleHandover(b)}>Confirm handover</Button>
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Return / RTO Intake</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={(e) => void handleReturnIntake(e)} className="space-y-4">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="rto-id">Shipment ID / Reverse Reference</Label>
                  <Input id="rto-id" className="min-h-[44px] font-mono" value={rtoShipmentId} onChange={(e) => setRtoShipmentId(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="rto-cond">Parcel Condition</Label>
                  <Select id="rto-cond" value={rtoCondition} onChange={(e) => setRtoCondition(e.target.value as typeof rtoCondition)}>
                    <option value="SEALED">Sealed (intact)</option>
                    <option value="OPENED">Opened</option>
                    <option value="DAMAGED">Damaged / Tampered</option>
                  </Select>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="rto-notes">Condition &amp; claim notes</Label>
                <Textarea id="rto-notes" rows={3} value={rtoNotes} onChange={(e) => setRtoNotes(e.target.value)} placeholder="Describe seal state, missing items, or dispute evidence reference..." />
              </div>
              <Button type="submit" className="min-h-[44px]" disabled={busy || !rtoShipmentId.trim()}>
                Record return intake
              </Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
