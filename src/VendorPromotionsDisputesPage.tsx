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
import { formatDateTime, formatInr, humanizeEnum, statusBadgeVariant } from './lib/format';

export type PromoTab = 'coupons' | 'flash-sales' | 'disputes' | 'loyalty';
type AnyRec = Record<string, unknown>;

const TABS: { id: PromoTab; label: string }[] = [
  { id: 'coupons', label: 'Coupons' },
  { id: 'flash-sales', label: 'Flash Sales' },
  { id: 'disputes', label: 'Disputes' },
  { id: 'loyalty', label: 'Loyalty' },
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

export default function VendorPromotionsDisputesPage({
  initialTab = 'coupons',
  canManageOrders = false,
  canManageDisputes = false,
}: {
  initialTab?: PromoTab;
  canManageOrders?: boolean;
  canManageDisputes?: boolean;
}) {
  const [tab, setTab] = useState<PromoTab>(initialTab);
  const [coupons, setCoupons] = useState<AnyRec[]>([]);
  const [flashSales, setFlashSales] = useState<AnyRec[]>([]);
  const [disputes, setDisputes] = useState<AnyRec[]>([]);
  const [loyaltyPrograms, setLoyaltyPrograms] = useState<AnyRec[]>([]);

  const [couponCode, setCouponCode] = useState('');
  const [couponTitle, setCouponTitle] = useState('');
  const [couponType, setCouponType] = useState<'PERCENT' | 'FLAT'>('PERCENT');
  const [couponValue, setCouponValue] = useState('10');
  const [minOrder, setMinOrder] = useState('0');

  const [saleTitle, setSaleTitle] = useState('');
  const [saleType, setSaleType] = useState<'PERCENT' | 'FLAT'>('PERCENT');
  const [saleValue, setSaleValue] = useState('15');
  const [saleStartsAt, setSaleStartsAt] = useState('');
  const [saleEndsAt, setSaleEndsAt] = useState('');

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [errors, setErrors] = useState<Partial<Record<PromoTab, string>>>({});

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const nextErrors: Partial<Record<PromoTab, string>> = {};
    const [cRes, fRes, dRes, lRes] = await Promise.allSettled([
      canManageOrders ? api.get<unknown>('/v1/commerce/coupons/admin') : Promise.resolve([]),
      api.get<unknown>(canManageOrders ? '/commerce/flash-sales' : '/commerce/flash-sales/active'),
      api.get<unknown>(canManageDisputes ? '/marketplace/disputes' : '/marketplace/disputes/mine'),
      api.get<unknown>('/food/loyalty/programs'),
    ]);

    if (cRes.status === 'fulfilled') setCoupons(asList(cRes.value));
    else nextErrors.coupons = cRes.reason instanceof Error ? cRes.reason.message : 'Could not load coupons.';

    if (fRes.status === 'fulfilled') setFlashSales(asList(fRes.value));
    else nextErrors['flash-sales'] = fRes.reason instanceof Error ? fRes.reason.message : 'Could not load flash sales.';

    if (dRes.status === 'fulfilled') setDisputes(asList(dRes.value));
    else nextErrors.disputes = dRes.reason instanceof Error ? dRes.reason.message : 'Could not load disputes.';

    if (lRes.status === 'fulfilled') setLoyaltyPrograms(asList(lRes.value));
    else nextErrors.loyalty = lRes.reason instanceof Error ? lRes.reason.message : 'Could not load loyalty programs.';

    setErrors(nextErrors);
    setLoading(false);
  }, [canManageOrders, canManageDisputes]);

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
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Action failed. Please try again.' });
    } finally {
      setBusy(false);
    }
  }

  async function createCoupon(event: FormEvent) {
    event.preventDefault();
    if (!couponCode.trim() || !couponTitle.trim()) return;
    await runAction(`Coupon ${couponCode.trim().toUpperCase()} created.`, async () => {
      await api.post('/v1/commerce/coupons/admin', {
        couponCode: couponCode.trim().toUpperCase(),
        title: couponTitle.trim(),
        couponType,
        value: Number(couponValue) || 0,
        minOrderAmount: Number(minOrder) || 0,
        active: true,
      });
      setCouponCode('');
      setCouponTitle('');
    });
  }

  async function createFlashSale(event: FormEvent) {
    event.preventDefault();
    if (!saleTitle.trim()) return;
    await runAction('Flash sale created.', async () => {
      await api.post('/commerce/flash-sales', {
        title: saleTitle.trim(),
        discountType: saleType,
        discountValue: Number(saleValue) || 0,
        startsAt: saleStartsAt || new Date().toISOString(),
        endsAt: saleEndsAt || new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      });
      setSaleTitle('');
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Promotions, Disputes & Loyalty"
        description="Manage seller coupons, flash sales, order disputes, and community loyalty rewards."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!canManageOrders ? (
              <Badge variant="primary">Requires: Manage Commerce Orders</Badge>
            ) : null}
            <Button variant="outline" className="min-h-[44px]" onClick={() => void loadAll()} disabled={loading || busy}>
              Refresh
            </Button>
          </div>
        }
      />

      {notice ? (
        <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>
          {notice.text}
        </NotificationBanner>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Coupons" value={loading ? '…' : errors.coupons ? 'Unavailable' : String(coupons.length)} />
        <StatCard label="Flash Sales" value={loading ? '…' : errors['flash-sales'] ? 'Unavailable' : String(flashSales.length)} />
        <StatCard label="Disputes" value={loading ? '…' : errors.disputes ? 'Unavailable' : String(disputes.length)} />
        <StatCard label="Loyalty Programs" value={loading ? '…' : errors.loyalty ? 'Unavailable' : String(loyaltyPrograms.length)} />
      </div>

      <div role="tablist" aria-label="Promotions modules" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`vendor-tab-btn px-4 py-2 text-sm font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] ${
                active
                  ? 'bg-[var(--primary)] text-white shadow-xs'
                  : 'border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]'
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <Card>
          <CardContent className="grid min-h-40 place-items-center p-6">
            <Spinner label="Loading promotions and disputes" />
          </CardContent>
        </Card>
      ) : null}

      {!loading && tab === 'coupons' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div>
            {canManageOrders ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Create Coupon</CardTitle>
                </CardHeader>
                <CardContent>
                  <form className="space-y-4" onSubmit={(e) => void createCoupon(e)}>
                    <div className="space-y-1.5">
                      <Label htmlFor="cp-code">Coupon code *</Label>
                      <Input
                        id="cp-code"
                        className="min-h-[44px] font-mono uppercase"
                        required
                        placeholder="e.g. MANA10"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="cp-title">Title *</Label>
                      <Input
                        id="cp-title"
                        className="min-h-[44px]"
                        required
                        placeholder="New Year Pantry Offer"
                        value={couponTitle}
                        onChange={(e) => setCouponTitle(e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-type">Type</Label>
                        <Select
                          id="cp-type"
                          className="min-h-[44px]"
                          value={couponType}
                          onChange={(e) => setCouponType(e.target.value as 'PERCENT' | 'FLAT')}
                        >
                          <option value="PERCENT">Percent (%)</option>
                          <option value="FLAT">Flat (₹)</option>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="cp-val">Value *</Label>
                        <Input
                          id="cp-val"
                          className="min-h-[44px] font-mono tabular-nums"
                          required
                          type="number"
                          min="1"
                          value={couponValue}
                          onChange={(e) => setCouponValue(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="cp-min">Minimum order (₹)</Label>
                      <Input
                        id="cp-min"
                        className="min-h-[44px] font-mono tabular-nums"
                        type="number"
                        min="0"
                        value={minOrder}
                        onChange={(e) => setMinOrder(e.target.value)}
                      />
                    </div>
                    <Button type="submit" className="min-h-[44px] w-full" loading={busy}>
                      Create coupon
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ) : (
              <NotificationBanner variant="info">
                Managing commerce coupons requires <strong>Manage Commerce Orders</strong> permission.
              </NotificationBanner>
            )}
          </div>

          <div className="space-y-4 lg:col-span-2">
            {errors.coupons ? (
              <NotificationBanner variant="warning">{errors.coupons}</NotificationBanner>
            ) : coupons.length === 0 ? (
              <EmptyState title="No coupons configured" description="Discount codes created for your store appear here." />
            ) : (
              coupons.map((c, idx) => {
                const id = Number(c.id);
                const val = c.value != null ? (String(c.couponType).toUpperCase() === 'FLAT' ? formatInr(Number(c.value)) : `${String(c.value)}%`) : '—';
                return (
                  <Card key={String(id || idx)}>
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-base font-bold text-[var(--primary)]">
                            {textOf(c, 'couponCode', 'code')}
                          </span>
                          <Badge variant={c.active ? 'success' : 'default'}>{c.active ? 'Active' : 'Inactive'}</Badge>
                        </div>
                        <p className="font-semibold text-[var(--foreground)]">{textOf(c, 'title')}</p>
                        <p className="text-xs text-[var(--muted-foreground)] tabular-nums">
                          {humanizeEnum(textOf(c, 'couponType'))} · Discount: {val}
                          {c.minOrderAmount != null ? ` · Min order ${formatInr(Number(c.minOrderAmount))}` : ''}
                          {` · Used: ${textOf(c, 'usedCount') === '—' ? 0 : textOf(c, 'usedCount')}`}
                        </p>
                      </div>
                      {canManageOrders && id ? (
                        <Button
                          size="sm"
                          variant="danger"
                          className="min-h-[44px]"
                          disabled={busy}
                          onClick={() => void runAction('Coupon deleted.', () => api.delete(`/v1/commerce/coupons/admin/${id}`))}
                        >
                          Delete
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {!loading && tab === 'flash-sales' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <div>
            {canManageOrders ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Schedule Flash Sale</CardTitle>
                </CardHeader>
                <CardContent>
                  <form className="space-y-4" onSubmit={(e) => void createFlashSale(e)}>
                    <div className="space-y-1.5">
                      <Label htmlFor="fs-title">Sale title *</Label>
                      <Input
                        id="fs-title"
                        className="min-h-[44px]"
                        required
                        placeholder="Weekend Millet Harvest"
                        value={saleTitle}
                        onChange={(e) => setSaleTitle(e.target.value)}
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label htmlFor="fs-type">Discount type</Label>
                        <Select
                          id="fs-type"
                          className="min-h-[44px]"
                          value={saleType}
                          onChange={(e) => setSaleType(e.target.value as 'PERCENT' | 'FLAT')}
                        >
                          <option value="PERCENT">Percent (%)</option>
                          <option value="FLAT">Flat (₹)</option>
                        </Select>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="fs-val">Discount *</Label>
                        <Input
                          id="fs-val"
                          className="min-h-[44px] font-mono tabular-nums"
                          required
                          type="number"
                          min="1"
                          value={saleValue}
                          onChange={(e) => setSaleValue(e.target.value)}
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fs-start">Starts at</Label>
                      <Input
                        id="fs-start"
                        className="min-h-[44px]"
                        type="datetime-local"
                        value={saleStartsAt}
                        onChange={(e) => setSaleStartsAt(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="fs-end">Ends at</Label>
                      <Input
                        id="fs-end"
                        className="min-h-[44px]"
                        type="datetime-local"
                        value={saleEndsAt}
                        onChange={(e) => setSaleEndsAt(e.target.value)}
                      />
                    </div>
                    <Button type="submit" className="min-h-[44px] w-full" loading={busy}>
                      Launch flash sale
                    </Button>
                  </form>
                </CardContent>
              </Card>
            ) : (
              <NotificationBanner variant="info">
                Launching flash sales requires <strong>Manage Commerce Orders</strong> permission.
              </NotificationBanner>
            )}
          </div>

          <div className="space-y-4 lg:col-span-2">
            {errors['flash-sales'] ? (
              <NotificationBanner variant="warning">{errors['flash-sales']}</NotificationBanner>
            ) : flashSales.length === 0 ? (
              <EmptyState title="No flash sales right now" description="Time-limited store promotions appear here." />
            ) : (
              flashSales.map((fs, idx) => {
                const saleId = Number(fs.id ?? fs.saleId);
                const status = textOf(fs, 'status');
                const discountLabel =
                  fs.discountValue != null
                    ? String(fs.discountType).toUpperCase() === 'FLAT'
                      ? formatInr(Number(fs.discountValue))
                      : `${String(fs.discountValue)}% off`
                    : '—';
                return (
                  <Card key={String(saleId || idx)}>
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-semibold text-[var(--foreground)]">{textOf(fs, 'title', 'name')}</h2>
                          <Badge variant={statusBadgeVariant(status === '—' ? 'ACTIVE' : status)}>
                            {status === '—' ? 'Active' : humanizeEnum(status)}
                          </Badge>
                        </div>
                        <p className="text-xs text-[var(--muted-foreground)] tabular-nums">
                          {discountLabel} · {formatDateTime(textOf(fs, 'startsAt'))} → {formatDateTime(textOf(fs, 'endsAt'))}
                        </p>
                      </div>
                      {canManageOrders && saleId && status.toUpperCase() !== 'CANCELLED' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-[44px]"
                          disabled={busy}
                          onClick={() => void runAction('Flash sale cancelled.', () => api.post(`/commerce/flash-sales/${saleId}/cancel`))}
                        >
                          Cancel sale
                        </Button>
                      ) : null}
                    </CardContent>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      ) : null}

      {!loading && tab === 'disputes' ? (
        errors.disputes ? (
          <NotificationBanner variant="warning">{errors.disputes}</NotificationBanner>
        ) : disputes.length === 0 ? (
          <EmptyState title="No disputes found" description="Order and marketplace disputes linked to your account appear here." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {disputes.map((d, idx) => {
              const id = Number(d.id);
              const status = textOf(d, 'status').toUpperCase();
              return (
                <Card key={String(id || idx)}>
                  <CardContent className="space-y-2 p-5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold text-[var(--foreground)]">{textOf(d, 'reason', 'title', 'disputeType')}</h2>
                      <Badge variant={statusBadgeVariant(status)}>{humanizeEnum(status)}</Badge>
                    </div>
                    {d.description ? <p className="text-[var(--muted-foreground)]">{String(d.description)}</p> : null}
                    <p className="font-mono text-xs text-[var(--muted-foreground)]">
                      Order / Listing: {textOf(d, 'orderId', 'listingId', 'listingTitle')}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {!loading && tab === 'loyalty' ? (
        errors.loyalty ? (
          <NotificationBanner variant="warning">{errors.loyalty}</NotificationBanner>
        ) : loyaltyPrograms.length === 0 ? (
          <EmptyState title="No loyalty programs" description="Partner loyalty programs appear here once configured." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {loyaltyPrograms.map((lp, idx) => {
              const status = textOf(lp, 'status');
              return (
                <Card key={String(lp.id ?? idx)}>
                  <CardContent className="space-y-2 p-5 text-sm">
                    <div className="flex items-start justify-between gap-2">
                      <h2 className="font-semibold text-[var(--foreground)]">{textOf(lp, 'name', 'title')}</h2>
                      <Badge variant={statusBadgeVariant(status === '—' ? 'ACTIVE' : status)}>
                        {status === '—' ? 'Active' : humanizeEnum(status)}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)]">{textOf(lp, 'description', 'rewardRule')}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}
    </div>
  );
}
