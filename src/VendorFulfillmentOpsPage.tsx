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
  Label,
  NotificationBanner,
  PageHeader,
  Select,
  Spinner,
  StatCard,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { localDate } from './lib/dates';
import { humanizeEnum, statusBadgeVariant } from './lib/format';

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

  const [orderNumber, setOrderNumber] = useState('');
  const [qrToken, setQrToken] = useState('');
  const [collectorPin, setCollectorPin] = useState('');

  const [ruleName, setRuleName] = useState('');
  const [ruleCategory, setRuleCategory] = useState('GROCERY');
  const [feePercent, setFeePercent] = useState('5');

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
        description="Verify buyer pickups, dispatch wholesale bulk orders, configure commission rules, and set production capacity."
        actions={
          <Button variant="outline" className="min-h-[44px]" disabled={loading || busy} onClick={() => void loadAll()}>
            Refresh
          </Button>
        }
      />

      {notice && (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Group-Buy Pickups" value={<span className="tabular-nums">{groupOrders.length}</span>} />
        <StatCard label="Bulk Orders" value={<span className="tabular-nums">{bulkOrders.length}</span>} />
        <StatCard label="Commission Rules" value={<span className="tabular-nums">{rules.length}</span>} />
        <StatCard label="Capacity Records" value={<span className="tabular-nums">{capacities.length}</span>} />
      </div>

      <div role="tablist" aria-label="Fulfillment sections" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {TABS.map(([id, label]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={`vendor-tab-btn px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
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
            <Spinner label="Loading fulfillment tools" />
          </CardContent>
        </Card>
      ) : null}

      {!loading && tab === 'pickup-scanner' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Verify Pickup</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={verifyPickup} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="pv-order">Order number</Label>
                  <Input
                    id="pv-order"
                    className="min-h-[44px] font-mono"
                    placeholder="e.g. GB-2026-001"
                    value={orderNumber}
                    onChange={(e) => setOrderNumber(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pv-qr">QR token</Label>
                  <Input
                    id="pv-qr"
                    className="min-h-[44px] font-mono"
                    placeholder="Scan or paste QR token"
                    value={qrToken}
                    onChange={(e) => setQrToken(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="pv-pin">Collector PIN (optional)</Label>
                  <Input
                    id="pv-pin"
                    className="min-h-[44px] font-mono"
                    placeholder="4-digit PIN"
                    value={collectorPin}
                    onChange={(e) => setCollectorPin(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  className="min-h-[44px] w-full"
                  loading={busy}
                  disabled={!orderNumber.trim() && !qrToken.trim()}
                >
                  Verify pickup
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-lg">Group-Buy Orders ({groupOrders.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {groupOrders.length === 0 ? (
                <EmptyState title="No group-buy orders yet" description="Orders queued for pickup verification appear here." />
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {groupOrders.slice(0, 20).map((ord, idx) => {
                    const status = textOf(ord, 'fulfillmentStatus', 'status');
                    return (
                      <div key={String(ord.orderNumber ?? ord.id ?? idx)} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                        <div>
                          <p className="font-mono font-semibold text-[var(--foreground)]">{textOf(ord, 'orderNumber', 'id')}</p>
                          <p className="text-xs text-[var(--muted-foreground)]">{textOf(ord, 'dealTitle', 'buyerName')}</p>
                        </div>
                        <Badge variant={statusBadgeVariant(status)}>{humanizeEnum(status)}</Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'bulk-orders' && (
        <div className="space-y-4">
          {bulkOrders.length === 0 ? (
            <EmptyState title="No bulk orders found" description="Wholesale and event bulk orders appear here." />
          ) : (
            bulkOrders.map((bo, idx) => {
              const code = textOf(bo, 'orderCode', 'code');
              const status = textOf(bo, 'status');
              return (
                <Card key={code === '—' ? idx : code}>
                  <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-[var(--foreground)]">{code}</span>
                        <Badge variant={statusBadgeVariant(status)}>{humanizeEnum(status)}</Badge>
                      </div>
                      <p className="font-semibold text-[var(--foreground)]">{textOf(bo, 'title', 'customerName', 'category')}</p>
                      <p className="text-xs text-[var(--muted-foreground)] tabular-nums">
                        Category: {textOf(bo, 'category')} · Qty: {textOf(bo, 'quantity', 'totalQuantity')}
                      </p>
                    </div>
                    {canManageOrders && code !== '—' ? (
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          className="min-h-[44px]"
                          disabled={busy}
                          onClick={() =>
                            void runAction('Bulk order confirmed.', () =>
                              api.patch(`/v1/commerce/bulk-orders/admin/${encodeURIComponent(code)}/status`, { status: 'CONFIRMED' }),
                            )
                          }
                        >
                          Confirm
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-[44px]"
                          disabled={busy}
                          onClick={() =>
                            void runAction('Bulk order dispatched.', () =>
                              api.patch(`/v1/commerce/bulk-orders/admin/${encodeURIComponent(code)}/status`, { status: 'DISPATCHED' }),
                            )
                          }
                        >
                          Dispatch
                        </Button>
                      </div>
                    ) : null}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      )}

      {!loading && tab === 'commission-rules' && (
        !canManageOrders ? (
          <EmptyState
            title="Permission required"
            description="Manage Commerce Orders permission is required to view or edit commission rules."
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-3">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Add Commission Rule</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={createRule} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="cr-name">Rule name *</Label>
                    <Input
                      id="cr-name"
                      className="min-h-[44px]"
                      placeholder="Wholesale Millet Tier"
                      value={ruleName}
                      onChange={(e) => setRuleName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cr-cat">Category</Label>
                    <Select id="cr-cat" className="min-h-[44px]" value={ruleCategory} onChange={(e) => setRuleCategory(e.target.value)}>
                      <option value="GROCERY">Grocery</option>
                      <option value="FRESH">Fresh</option>
                      <option value="SERVICES">Services</option>
                      <option value="MARKETPLACE">Marketplace</option>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cr-pct">Fee percent (%) *</Label>
                    <Input
                      id="cr-pct"
                      className="min-h-[44px] font-mono tabular-nums"
                      type="number"
                      step="0.1"
                      min="0"
                      max="100"
                      value={feePercent}
                      onChange={(e) => setFeePercent(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" className="min-h-[44px] w-full" loading={busy}>
                    Save rule
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-lg">Configured Rules ({rules.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {rules.length === 0 ? (
                  <EmptyState title="No commission rules configured" description="Create category or channel fee rules on the left." />
                ) : (
                  <div className="space-y-3">
                    {rules.map((r, idx) => (
                      <div key={String(r.id ?? idx)} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-4 text-sm">
                        <div>
                          <p className="font-semibold text-[var(--foreground)]">{textOf(r, 'ruleName')}</p>
                          <p className="text-xs text-[var(--muted-foreground)] tabular-nums">
                            {humanizeEnum(textOf(r, 'category'))} · Fee: {textOf(r, 'feePercent')}%
                          </p>
                        </div>
                        {r.id ? (
                          <Button
                            size="sm"
                            variant="danger"
                            className="min-h-[44px]"
                            disabled={busy}
                            onClick={() => void runAction('Commission rule deleted.', () => api.delete(`/v1/commerce/commission-rules/${String(r.id)}`))}
                          >
                            Delete
                          </Button>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )
      )}

      {!loading && tab === 'capacity' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Set Daily Capacity</CardTitle>
            </CardHeader>
            <CardContent>
              {vendorId ? (
                <form onSubmit={saveCapacity} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="cap-prod">Product ID *</Label>
                    <Input
                      id="cap-prod"
                      className="min-h-[44px] font-mono"
                      placeholder="PROD-GHEE-500"
                      value={productId}
                      onChange={(e) => setProductId(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cap-date">Date *</Label>
                    <Input
                      id="cap-date"
                      className="min-h-[44px]"
                      type="date"
                      value={productionDate}
                      onChange={(e) => setProductionDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="cap-max">Max capacity *</Label>
                    <Input
                      id="cap-max"
                      className="min-h-[44px] font-mono tabular-nums"
                      type="number"
                      min="0"
                      value={maxCapacity}
                      onChange={(e) => setMaxCapacity(e.target.value)}
                      required
                    />
                  </div>
                  <Button type="submit" className="min-h-[44px] w-full" loading={busy}>
                    Save capacity
                  </Button>
                </form>
              ) : (
                <NotificationBanner variant="info">
                  Vendor context is required to set daily production capacity.
                </NotificationBanner>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle className="text-lg">Capacity Schedule ({capacities.length})</CardTitle>
            </CardHeader>
            <CardContent>
              {capacities.length === 0 ? (
                <EmptyState title="No capacity limits set" description="Daily kitchen and batch production caps appear here." />
              ) : (
                <div className="space-y-3">
                  {capacities.map((c, idx) => (
                    <div key={String(c.id ?? idx)} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-4 text-sm">
                      <div>
                        <p className="font-semibold text-[var(--foreground)]">{textOf(c, 'productName', 'productId')}</p>
                        <p className="font-mono text-xs text-[var(--muted-foreground)] tabular-nums">
                          {textOf(c, 'productionDate')} · Reserved: {textOf(c, 'reservedQuantity')} / Max: {textOf(c, 'maxCapacity')}
                        </p>
                      </div>
                      <Badge variant={c.isSoldOut ? 'danger' : 'success'}>
                        {c.isSoldOut ? 'Sold out' : `Available (${textOf(c, 'availableQuantity')})`}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
