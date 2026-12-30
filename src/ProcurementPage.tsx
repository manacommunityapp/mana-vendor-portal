import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  createSupplierProcurementApi,
  type SupplierCatalogProduct,
  type SupplierFeedbackEvent,
  type SupplierPortalAccount,
  type SupplierPortalAuction,
  type SupplierPortalPo,
  type SupplierPortalQuote,
  type SupplierPortalRfq,
} from '@manacommunityapp/api-sdk';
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
  Spinner,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import { NO_PROBLEMS, trackLoads } from './lib/loadProblems';
import { daysFromNow } from './lib/dates';
import { formatDate, formatInr, humanizeEnum, statusBadgeVariant } from './lib/format';

const supplierApi = createSupplierProcurementApi(api);
const fmt = (n?: number | null) => formatInr(Number(n ?? 0));

type Tab = 'rfqs' | 'auctions' | 'quotes' | 'orders' | 'catalogue' | 'feedback';

export default function ProcurementPage() {
  const [tab, setTab] = useState<Tab>('rfqs');
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const [accounts, setAccounts] = useState<SupplierPortalAccount[]>([]);
  const [rfqs, setRfqs] = useState<SupplierPortalRfq[]>([]);
  const [auctions, setAuctions] = useState<SupplierPortalAuction[]>([]);
  const [quotes, setQuotes] = useState<SupplierPortalQuote[]>([]);
  const [orders, setOrders] = useState<SupplierPortalPo[]>([]);
  const [products, setProducts] = useState<SupplierCatalogProduct[]>([]);
  const [feedback, setFeedback] = useState<SupplierFeedbackEvent[]>([]);

  const [quotePrices, setQuotePrices] = useState<Record<number, string>>({});
  const [bidAmount, setBidAmount] = useState<Record<number, string>>({});
  const [replyText, setReplyText] = useState<Record<number, string>>({});

  const [prodName, setProdName] = useState('');
  const [prodUnit, setProdUnit] = useState('units');
  const [prodPrice, setProdPrice] = useState('');
  const [prodMoq, setProdMoq] = useState('10');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const loads = trackLoads();
      const me = await supplierApi.me();
      setAccounts(me);
      if (me.length > 0) {
        const [r, a, q, o, p, f] = await Promise.all([
          loads.load('open requests', supplierApi.openRfqs(), []),
          loads.load('auctions', supplierApi.auctions(), []),
          loads.load('your quotes', supplierApi.myQuotes(), []),
          loads.load('purchase orders', supplierApi.purchaseOrders(), []),
          loads.load('products', supplierApi.products(), []),
          loads.load('feedback', supplierApi.performance(), []),
        ]);
        setRfqs(r);
        setAuctions(a);
        setQuotes(q);
        setOrders(o);
        setProducts(p);
        setFeedback(f);
      }
      setProblems(loads.problems());
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load supplier procurement data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function runAction(fn: () => Promise<void>, message: string) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await fn();
      setNotice(message);
      await loadAll();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed.');
    } finally {
      setBusy(false);
    }
  }

  async function handleQuickQuote(rfq: SupplierPortalRfq) {
    const items = rfq.items
      .map((item) => ({
        rfqItemId: item.id,
        pricePerUnit: Number(quotePrices[item.id] || 0),
        gstPercent: 18,
        leadTimeDays: 3,
      }))
      .filter((i) => i.pricePerUnit > 0);
    if (items.length === 0) {
      setError('Enter a unit price for at least one item before submitting a quote.');
      return;
    }
    const validUntil = daysFromNow(14);
    const deliveryDate = rfq.deliveryDeadline || daysFromNow(21);
    await runAction(() => supplierApi.submitQuote(rfq.id, { items, validUntil, deliveryDate }).then(() => undefined), 'Quotation submitted.');
  }

  async function handleCreateProduct(e: FormEvent) {
    e.preventDefault();
    await runAction(async () => {
      await supplierApi.createProduct({
        name: prodName.trim(),
        category: 'OTHER',
        unit: prodUnit.trim() || 'units',
        wholesalePrice: Number(prodPrice),
        moq: Number(prodMoq) || 1,
      });
      setProdName('');
      setProdPrice('');
    }, 'Wholesale product added.');
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="grid min-h-48 place-items-center p-6">
          <Spinner label="Loading society procurement" />
        </CardContent>
      </Card>
    );
  }

  if (accounts.length === 0) {
    return (
      <div className="space-y-6">
        <PageHeader title="Society Procurement" description="Respond to housing society RFQs, reverse auctions, and purchase orders." />
        <EmptyState
          title="Not linked as a society supplier yet"
          description="Ask a community administrator to add your business with this account's mobile number to receive RFQs and purchase orders."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Society Procurement"
        description={`Supplier portal for Mana society RFQs, reverse auctions, purchase orders, and wholesale catalogue.`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="success">Linked: {accounts.map((a) => a.businessName).join(', ')}</Badge>
            <Button variant="outline" className="min-h-[44px]" onClick={() => void loadAll()} disabled={busy}>
              Refresh
            </Button>
          </div>
        }
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />
      {notice ? (
        <NotificationBanner variant="success" onDismiss={() => setNotice('')}>
          {notice}
        </NotificationBanner>
      ) : null}

      <div role="tablist" aria-label="Procurement sections" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {(
          [
            ['rfqs', `Open RFQs (${rfqs.length})`],
            ['auctions', `Auctions (${auctions.length})`],
            ['quotes', `My Quotes (${quotes.length})`],
            ['orders', `Purchase Orders (${orders.length})`],
            ['catalogue', `Catalogue (${products.length})`],
            ['feedback', `Reliability (${feedback.length})`],
          ] as [Tab, string][]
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

      {tab === 'rfqs' ? (
        rfqs.length === 0 ? (
          <EmptyState title="No open RFQs" description="Society requests for quotations will appear here." />
        ) : (
          <div className="space-y-4">
            {rfqs.map((r) => (
              <Card key={r.id}>
                <CardContent className="space-y-4 p-5 sm:p-6">
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-3">
                    <div className="space-y-1">
                      <span className="font-mono text-xs font-semibold text-[var(--primary)]">{r.rfqNumber}</span>
                      <h3 className="font-heading text-base font-semibold text-[var(--foreground)]">{r.title}</h3>
                      <p className="text-xs text-[var(--muted-foreground)]">
                        Quote by {r.quotationDeadline} · Deliver to {r.deliveryLocation}
                      </p>
                    </div>
                    <Badge variant={r.myQuote ? statusBadgeVariant(r.myQuote.status) : 'warning'}>
                      {r.myQuote ? humanizeEnum(r.myQuote.status) : 'Quote needed'}
                    </Badge>
                  </div>
                  <div className="space-y-2">
                    {r.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--border)] bg-[var(--muted)]/45 p-3 text-sm"
                      >
                        <span className="font-medium text-[var(--foreground)]">
                          {item.productName} ({item.quantity} {item.unit})
                        </span>
                        {!r.myQuote && (
                          <Input
                            className="min-h-[44px] w-44 font-mono tabular-nums"
                            type="number"
                            min="0"
                            step="0.01"
                            aria-label={`Unit price for ${item.productName}`}
                            placeholder={`₹ / ${item.unit}`}
                            value={quotePrices[item.id] || ''}
                            onChange={(e) => setQuotePrices((prev) => ({ ...prev, [item.id]: e.target.value }))}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                  {!r.myQuote ? (
                    <Button className="min-h-[44px]" disabled={busy} onClick={() => void handleQuickQuote(r)}>
                      Submit Quote
                    </Button>
                  ) : (
                    <p className="font-mono text-sm font-semibold text-emerald-700 tabular-nums">
                      Submitted quote: {fmt(r.myQuote.grandTotal)} incl. GST
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : tab === 'auctions' ? (
        auctions.length === 0 ? (
          <EmptyState title="No live auctions" description="Reverse auctions open to you will appear here." />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {auctions.map((a) => (
              <Card key={a.rfq.id}>
                <CardContent className="space-y-4 p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-[var(--foreground)]">{a.rfq.title}</h3>
                    <Badge variant="info">{a.myRank ? `Rank #${a.myRank}` : `${a.bidCount} bids`}</Badge>
                  </div>
                  <p className="text-sm text-[var(--muted-foreground)]">
                    Lowest bid:{' '}
                    <strong className="font-mono text-[var(--foreground)] tabular-nums">
                      {a.lowestBid != null ? fmt(a.lowestBid) : 'None yet'}
                    </strong>
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Input
                      type="number"
                      className="min-h-[44px] flex-1 font-mono tabular-nums"
                      placeholder="Total bid ₹"
                      aria-label={`Total bid for ${a.rfq.title}`}
                      value={bidAmount[a.rfq.id] || ''}
                      onChange={(e) => setBidAmount((prev) => ({ ...prev, [a.rfq.id]: e.target.value }))}
                    />
                    <Button
                      className="min-h-[44px]"
                      disabled={busy || !bidAmount[a.rfq.id]}
                      onClick={() =>
                        void runAction(() => supplierApi.bid(a.rfq.id, Number(bidAmount[a.rfq.id])).then(() => undefined), 'Bid placed.')
                      }
                    >
                      Place bid
                    </Button>
                  </div>
                  {a.myBid != null && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="min-h-[44px]"
                      onClick={() => void runAction(() => supplierApi.withdrawBid(a.rfq.id).then(() => undefined), 'Bid withdrawn.')}
                    >
                      Withdraw ({fmt(a.myBid)})
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : tab === 'quotes' ? (
        quotes.length === 0 ? (
          <EmptyState title="No quotes submitted" description="Your submitted quotations will appear here." />
        ) : (
          <div className="space-y-3">
            {quotes.map((q) => (
              <Card key={q.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                  <div>
                    <p className="font-semibold text-[var(--foreground)]">
                      {q.rfqTitle} <span className="font-mono text-xs text-[var(--muted-foreground)]">({q.rfqNumber})</span>
                    </p>
                    <p className="font-mono text-sm text-[var(--muted-foreground)] tabular-nums">
                      {fmt(q.grandTotal)} · Delivery {q.deliveryDate}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={statusBadgeVariant(q.status)}>{humanizeEnum(q.status)}</Badge>
                    {(q.status === 'SUBMITTED' || q.status === 'SHORTLISTED') && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="min-h-[44px]"
                        onClick={() => void runAction(() => supplierApi.withdrawQuote(q.id).then(() => undefined), 'Quote withdrawn.')}
                      >
                        Withdraw
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : tab === 'orders' ? (
        orders.length === 0 ? (
          <EmptyState title="No purchase orders yet" description="Orders awarded by societies appear here." />
        ) : (
          <div className="space-y-3">
            {orders.map((po) => (
              <Card key={po.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold text-[var(--foreground)]">{po.poNumber}</span>
                      <Badge variant={statusBadgeVariant(po.status)}>{humanizeEnum(po.status)}</Badge>
                    </div>
                    <p className="text-sm text-[var(--muted-foreground)] tabular-nums">
                      <span className="font-mono font-semibold text-[var(--foreground)]">{fmt(po.grandTotal)}</span> · Deliver to{' '}
                      {po.deliveryAddress} by {po.deliveryDeadline}
                    </p>
                  </div>
                  {po.status === 'SENT' && (
                    <Button
                      className="min-h-[44px]"
                      disabled={busy}
                      onClick={() => void runAction(() => supplierApi.acknowledge(po.id).then(() => undefined), 'Purchase order acknowledged.')}
                    >
                      Confirm Order
                    </Button>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
        )
      ) : tab === 'catalogue' ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Add Wholesale Product</CardTitle>
            </CardHeader>
            <CardContent>
              <form className="space-y-4" onSubmit={(e) => void handleCreateProduct(e)}>
                <div className="space-y-1.5">
                  <Label htmlFor="sup-name">Product name *</Label>
                  <Input
                    id="sup-name"
                    className="min-h-[44px]"
                    placeholder="Product name"
                    required
                    value={prodName}
                    onChange={(e) => setProdName(e.target.value)}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="sup-unit">Unit</Label>
                    <Input
                      id="sup-unit"
                      className="min-h-[44px]"
                      placeholder="e.g. 25 kg"
                      value={prodUnit}
                      onChange={(e) => setProdUnit(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="sup-moq">MOQ</Label>
                    <Input
                      id="sup-moq"
                      className="min-h-[44px] font-mono tabular-nums"
                      type="number"
                      min="1"
                      value={prodMoq}
                      onChange={(e) => setProdMoq(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="sup-price">Wholesale price (₹) *</Label>
                  <Input
                    id="sup-price"
                    className="min-h-[44px] font-mono tabular-nums"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                  />
                </div>
                <Button className="min-h-[44px] w-full" type="submit" loading={busy}>
                  Add to catalogue
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="space-y-3 lg:col-span-2">
            {products.length === 0 ? (
              <EmptyState title="No wholesale products" description="Add wholesale catalogue items to participate in society RFQs." />
            ) : (
              products.map((p) => (
                <Card key={p.id}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                    <div>
                      <p className="font-semibold text-[var(--foreground)]">{p.name}</p>
                      <p className="font-mono text-xs text-[var(--muted-foreground)] tabular-nums">
                        {fmt(p.wholesalePrice)} / {p.unit} · MOQ {p.moq}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant={p.inStock ? 'outline' : 'primary'}
                      className="min-h-[44px]"
                      onClick={() =>
                        void runAction(() => supplierApi.updateProduct(p.id, { inStock: !p.inStock }).then(() => undefined), 'Stock updated.')
                      }
                    >
                      {p.inStock ? 'In Stock' : 'Out of Stock'}
                    </Button>
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </div>
      ) : feedback.length === 0 ? (
        <EmptyState title="No performance feedback yet" description="Delivery ratings and notes from societies appear here." />
      ) : (
        <div className="space-y-3">
          {feedback.map((f) => (
            <Card key={f.id}>
              <CardContent className="space-y-3 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--foreground)]">{humanizeEnum(f.eventType)}</span>
                  <span className="text-xs text-[var(--muted-foreground)] tabular-nums">{formatDate(f.createdAt)}</span>
                </div>
                {f.notes && <p className="text-sm text-[var(--muted-foreground)]">{f.notes}</p>}
                {f.supplierResponse ? (
                  <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
                    Your reply: {f.supplierResponse}
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Input
                      className="min-h-[44px] flex-1"
                      placeholder="Write supplier response…"
                      aria-label="Supplier response"
                      value={replyText[f.id] || ''}
                      onChange={(e) => setReplyText((prev) => ({ ...prev, [f.id]: e.target.value }))}
                    />
                    <Button
                      className="min-h-[44px]"
                      disabled={busy || !replyText[f.id]}
                      onClick={() =>
                        void runAction(
                          () => supplierApi.respondPerformance(f.id, replyText[f.id]).then(() => undefined),
                          'Response saved.',
                        )
                      }
                    >
                      Submit reply
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
