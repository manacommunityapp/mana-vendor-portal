import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  NotificationBanner,
  PageHeader,
  Select,
  Spinner,
  StatCard,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { localDate } from './lib/dates';

export type FulfillmentOpsTab = 'pickup-scanner' | 'bulk-orders' | 'commission-rules' | 'capacity';

type AnyRec = Record<string, unknown>;

const TABS: Array<[FulfillmentOpsTab, string]> = [
  ['pickup-scanner', 'Pickup Verify'],
  ['bulk-orders', 'Bulk Orders'],
  ['commission-rules', 'Commission Rules'],
  ['capacity', 'Production Capacity'],
];

function asList(value: unknown): AnyRec[] {
  if (Array.isArray(value)) return value as AnyRec[];
  if (value && typeof value === 'object') {
    const obj = value as { data?: unknown; content?: unknown };
    if (Array.isArray(obj.data)) return obj.data as AnyRec[];
    if (Array.isArray(obj.content)) return obj.content as AnyRec[];
  }
  return [];
}

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

export default function VendorFulfillmentOpsPage({
  vendorId,
  canManageOrders,
  initialTab = 'pickup-scanner',
}: {
  vendorId: number | null;
  canManageOrders: boolean;
  initialTab?: FulfillmentOpsTab;
}) {
  const [tab, setTab] = useState<FulfillmentOpsTab>(initialTab);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [groupOrders, setGroupOrders] = useState<AnyRec[]>([]);
  const [bulkOrders, setBulkOrders] = useState<AnyRec[]>([]);
  const [rules, setRules] = useState<AnyRec[]>([]);
  const [capacities, setCapacities] = useState<AnyRec[]>([]);

  // Pickup verification form
  const [orderNumber, setOrderNumber] = useState('');
  const [qrToken, setQrToken] = useState('');
  const [collectorPin, setCollectorPin] = useState('');

  // Commission rule form
  const [ruleName, setRuleName] = useState('');
  const [ruleCategory, setRuleCategory] = useState('GROCERY');
  const [feePercent, setFeePercent] = useState('5');

  // Capacity form
  const [productId, setProductId] = useState('');
  const [productionDate, setProductionDate] = useState(() => localDate());
  const [maxCapacity, setMaxCapacity] = useState('50');

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const capUrl = vendorId
        ? `/v1/vendor/production-capacity?vendorId=${encodeURIComponent(String(vendorId))}`
        : '/v1/vendor/production-capacity';
      const res = await Promise.allSettled([
        api.get<unknown>('/group-buying/vendor/orders'),
        api.get<unknown>(canManageOrders ? '/v1/commerce/bulk-orders/admin' : '/v1/commerce/bulk-orders/my'),
        canManageOrders ? api.get<unknown>('/v1/commerce/commission-rules') : Promise.resolve([]),
        api.get<unknown>(capUrl),
      ]);
      setGroupOrders(res[0].status === 'fulfilled' ? asList(res[0].value) : []);
      setBulkOrders(res[1].status === 'fulfilled' ? asList(res[1].value) : []);
      setRules(res[2].status === 'fulfilled' ? asList(res[2].value) : []);
      setCapacities(res[3].status === 'fulfilled' ? asList(res[3].value) : []);
    } finally {
      setLoading(false);
    }
  }, [vendorId, canManageOrders]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function runAction(successText: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: successText });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed.' });
    } finally {
      setBusy(false);
    }
  }

  const verifyPickup = (e: FormEvent) => {
    e.preventDefault();
    if (!orderNumber.trim() && !qrToken.trim()) return;
    void runAction('Pickup pass verified and delivery marked complete.', async () => {
      await api.post('/group-buying/vendor/orders/verify-delivery', {
        orderNumber: orderNumber.trim() || undefined,
        qrToken: qrToken.trim() || undefined,
        collectorPin: collectorPin.trim() || undefined,
      });
      setOrderNumber('');
      setQrToken('');
      setCollectorPin('');
    });
  };

  const createRule = (e: FormEvent) => {
    e.preventDefault();
    if (!ruleName.trim()) return;
    void runAction('Commission rule created.', async () => {
      await api.post('/v1/commerce/commission-rules', {
        ruleName: ruleName.trim(),
        category: ruleCategory,
        feePercent: Number(feePercent) || 0,
        gstOnFee: true,
        active: true,
      });
      setRuleName('');
    });
  };

  const saveCapacity = (e: FormEvent) => {
    e.preventDefault();
    if (!vendorId || !productId.trim() || !productionDate) return;
    void runAction('Production capacity updated.', async () => {
      await api.post('/v1/vendor/production-capacity', {
        vendorId: String(vendorId),
        productId: productId.trim(),
        productionDate,
        maxCapacity: Math.max(0, Number(maxCapacity) || 0),
      });
      setProductId('');
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Pickup Verification, Bulk Orders, Commissions & Capacity"
        description="Verify group-buy pickup passes, manage B2B bulk orders, configure marketplace commission rules, and set daily production capacity."
      />

      {notice && (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Group-Buy Orders" value={groupOrders.length} />
        <StatCard label="Bulk Orders" value={bulkOrders.length} />
        <StatCard label="Commission Rules" value={rules.length} />
        <StatCard label="Capacity Records" value={capacities.length} />
      </div>

      <div className="flex flex-wrap gap-2">
        {TABS.map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>
            {label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="grid min-h-40 place-items-center"><Spinner label="Loading fulfillment tools" /></div>
      ) : null}

      {!loading && tab === 'pickup-scanner' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Verify Pickup Pass / Handover</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={verifyPickup} className="space-y-3">
                <Input placeholder="Order Number (e.g. GB-2026-001)" value={orderNumber} onChange={(e) => setOrderNumber(e.target.value)} />
                <Input placeholder="QR Token (paste from scanner)" value={qrToken} onChange={(e) => setQrToken(e.target.value)} />
                <div className="flex gap-2">
                  <Input placeholder="Collector PIN (optional)" value={collectorPin} onChange={(e) => setCollectorPin(e.target.value)} />
                  <Button type="submit" disabled={busy || (!orderNumber.trim() && !qrToken.trim())}>Verify</Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Group-Buy Orders ({groupOrders.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {groupOrders.length === 0 ? (
                <EmptyState title="No group-buy orders yet" description="Orders queued for pickup verification appear here." />
              ) : (
                groupOrders.slice(0, 20).map((ord, idx) => (
                  <div key={String(ord.orderNumber ?? ord.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-semibold">{textOf(ord, 'orderNumber', 'id')}</p>
                      <p className="text-xs text-slate-500">{textOf(ord, 'dealTitle', 'buyerName')}</p>
                    </div>
                    <Badge>{textOf(ord, 'fulfillmentStatus', 'status')}</Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'bulk-orders' && (
        <Card>
          <CardHeader><CardTitle>Bulk Orders ({bulkOrders.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {bulkOrders.length === 0 ? (
              <EmptyState title="No bulk orders found" description="Wholesale and event bulk orders appear here." />
            ) : (
              bulkOrders.map((bo, idx) => {
                const code = textOf(bo, 'orderCode', 'code');
                return (
                  <div key={code === '—' ? idx : code} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm">
                    <div>
                      <p className="font-semibold">{code} · {textOf(bo, 'title', 'customerName', 'category')}</p>
                      <p className="text-xs text-slate-500">Qty: {textOf(bo, 'quantity', 'totalQuantity')} · Status: {textOf(bo, 'status')}</p>
                    </div>
                    {canManageOrders && code !== '—' ? (
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Bulk order confirmed.', () => api.patch(`/v1/commerce/bulk-orders/admin/${encodeURIComponent(code)}/status`, { status: 'CONFIRMED' }))}>
                          Confirm
                        </Button>
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Bulk order dispatched.', () => api.patch(`/v1/commerce/bulk-orders/admin/${encodeURIComponent(code)}/status`, { status: 'DISPATCHED' }))}>
                          Dispatch
                        </Button>
                      </div>
                    ) : (
                      <Badge>{textOf(bo, 'status')}</Badge>
                    )}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      )}

      {!loading && tab === 'commission-rules' && (
        <Card>
          <CardHeader><CardTitle>Commission Rules ({rules.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {!canManageOrders ? (
              <EmptyState title="Permission required" description="Manage Commerce Orders permission is required to view or edit commission rules." />
            ) : (
              <>
                <form onSubmit={createRule} className="grid gap-2 sm:grid-cols-4">
                  <Input placeholder="Rule name" value={ruleName} onChange={(e) => setRuleName(e.target.value)} required />
                  <Select value={ruleCategory} onChange={(e) => setRuleCategory(e.target.value)}>
                    <option value="GROCERY">Grocery</option>
                    <option value="FRESH">Fresh</option>
                    <option value="SERVICES">Services</option>
                    <option value="MARKETPLACE">Marketplace</option>
                  </Select>
                  <Input type="number" step="0.1" min="0" max="100" placeholder="Fee %" value={feePercent} onChange={(e) => setFeePercent(e.target.value)} required />
                  <Button type="submit" disabled={busy}>Add Rule</Button>
                </form>
                {rules.length === 0 ? (
                  <EmptyState title="No commission rules configured" description="Create category or channel fee rules above." />
                ) : (
                  rules.map((r, idx) => (
                    <div key={String(r.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                      <div>
                        <p className="font-semibold">{textOf(r, 'ruleName')}</p>
                        <p className="text-xs text-slate-500">{textOf(r, 'category')} · Fee: {textOf(r, 'feePercent')}%</p>
                      </div>
                      {r.id ? (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Commission rule deleted.', () => api.delete(`/v1/commerce/commission-rules/${String(r.id)}`))}>
                          Delete
                        </Button>
                      ) : null}
                    </div>
                  ))
                )}
              </>
            )}
          </CardContent>
        </Card>
      )}

      {!loading && tab === 'capacity' && (
        <Card>
          <CardHeader><CardTitle>Daily Production Capacity ({capacities.length})</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {vendorId ? (
              <form onSubmit={saveCapacity} className="grid gap-2 sm:grid-cols-4">
                <Input placeholder="Product ID" value={productId} onChange={(e) => setProductId(e.target.value)} required />
                <Input type="date" value={productionDate} onChange={(e) => setProductionDate(e.target.value)} required />
                <Input type="number" min="0" placeholder="Max capacity" value={maxCapacity} onChange={(e) => setMaxCapacity(e.target.value)} required />
                <Button type="submit" disabled={busy}>Save Capacity</Button>
              </form>
            ) : (
              <p className="text-sm text-slate-500">Vendor context is required to set daily production capacity.</p>
            )}
            {capacities.length === 0 ? (
              <EmptyState title="No capacity limits set" description="Daily kitchen and batch production caps appear here." />
            ) : (
              capacities.map((c, idx) => (
                <div key={String(c.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <div>
                    <p className="font-semibold">{textOf(c, 'productName', 'productId')}</p>
                    <p className="text-xs text-slate-500">{textOf(c, 'productionDate')} · Reserved: {textOf(c, 'reservedQuantity')} / {textOf(c, 'maxCapacity')}</p>
                  </div>
                  <Badge variant={c.isSoldOut ? 'default' : 'success'}>
                    {c.isSoldOut ? 'Sold out' : `Avail ${textOf(c, 'availableQuantity')}`}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}
