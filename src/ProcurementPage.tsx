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
  EmptyState,
  Input,
  PageHeader,
  Spinner,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import { NO_PROBLEMS, trackLoads } from './lib/loadProblems';
import { daysFromNow } from './lib/dates';

const supplierApi = createSupplierProcurementApi(api);
const money = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 });
const fmt = (n?: number | null) => money.format(Number(n ?? 0));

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

  useEffect(() => { void loadAll(); }, [loadAll]);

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
    const items = rfq.items.map((item) => ({
      rfqItemId: item.id,
      pricePerUnit: Number(quotePrices[item.id] || 0),
      gstPercent: 18,
      leadTimeDays: 3,
    })).filter((i) => i.pricePerUnit > 0);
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

  if (loading) return <div className="grid min-h-48 place-items-center"><Spinner label="Loading society procurement" /></div>;

  if (accounts.length === 0) {
    return (
      <div className="space-y-4">
        <PageHeader title="Society Procurement" description="Respond to housing society RFQs, reverse auctions, and purchase orders." />
        <EmptyState
          title="Not linked as a society supplier yet"
          description="Ask a community administrator to add your business with this account's mobile number to receive RFQs and purchase orders."
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <PageHeader
          title="Society Procurement"
          description={`Linked supplier profile: ${accounts.map((a) => a.businessName).join(', ')}`}
        />
        <Button size="sm" variant="outline" onClick={() => void loadAll()} disabled={busy}>Refresh</Button>
      </div>

      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />}
      {notice ? <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p> : null}

      <nav className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {([
          ['rfqs', `Open RFQs (${rfqs.length})`],
          ['auctions', `Auctions (${auctions.length})`],
          ['quotes', `My Quotes (${quotes.length})`],
          ['orders', `Purchase Orders (${orders.length})`],
          ['catalogue', `Catalogue (${products.length})`],
          ['feedback', `Reliability (${feedback.length})`],
        ] as [Tab, string][]).map(([key, label]) => (
          <Button key={key} size="sm" variant={tab === key ? 'primary' : 'outline'} onClick={() => setTab(key)}>
            {label}
          </Button>
        ))}
      </nav>

      {tab === 'rfqs' ? (
        rfqs.length === 0 ? <EmptyState title="No open RFQs" description="Society requests for quotations will appear here." /> : (
          <div className="space-y-4">
            {rfqs.map((r) => (
              <Card key={r.id}><CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="font-semibold">{r.title}</h3>
                    <p className="text-xs text-slate-500">{r.rfqNumber} · Quote by {r.quotationDeadline} · Deliver to {r.deliveryLocation}</p>
                  </div>
                  <Badge variant={r.myQuote ? 'success' : 'warning'}>{r.myQuote ? r.myQuote.status : 'QUOTE NEEDED'}</Badge>
                </div>
                <div className="space-y-2">
                  {r.items.map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-slate-50 p-2 text-sm">
                      <span>{item.productName} ({item.quantity} {item.unit})</span>
                      {!r.myQuote && (
                        <Input
                          className="w-40"
                          type="number"
                          placeholder={`Unit price ₹/${item.unit}`}
                          value={quotePrices[item.id] || ''}
                          onChange={(e) => setQuotePrices((prev) => ({ ...prev, [item.id]: e.target.value }))}
                        />
                      )}
                    </div>
                  ))}
                </div>
                {!r.myQuote ? (
                  <Button size="sm" disabled={busy} onClick={() => void handleQuickQuote(r)}>Submit Quote</Button>
                ) : (
                  <p className="text-sm text-emerald-700">Submitted quote: {fmt(r.myQuote.grandTotal)} incl. GST</p>
                )}
              </CardContent></Card>
            ))}
          </div>
        )
      ) : tab === 'auctions' ? (
        auctions.length === 0 ? <EmptyState title="No live auctions" description="Reverse auctions open to you will appear here." /> : (
          <div className="grid gap-4 md:grid-cols-2">
            {auctions.map((a) => (
              <Card key={a.rfq.id}><CardContent className="space-y-3 p-5">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">{a.rfq.title}</h3>
                  <Badge>{a.myRank ? `Rank #${a.myRank}` : `${a.bidCount} bids`}</Badge>
                </div>
                <p className="text-sm text-slate-600">Lowest bid: <strong>{a.lowestBid != null ? fmt(a.lowestBid) : 'None yet'}</strong></p>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    placeholder="Total bid ₹"
                    value={bidAmount[a.rfq.id] || ''}
                    onChange={(e) => setBidAmount((prev) => ({ ...prev, [a.rfq.id]: e.target.value }))}
                  />
                  <Button disabled={busy || !bidAmount[a.rfq.id]} onClick={() => void runAction(() => supplierApi.bid(a.rfq.id, Number(bidAmount[a.rfq.id])).then(() => undefined), 'Bid placed.')}>Bid</Button>
                </div>
                {a.myBid != null && (
                  <Button size="sm" variant="outline" onClick={() => void runAction(() => supplierApi.withdrawBid(a.rfq.id).then(() => undefined), 'Bid withdrawn.')}>Withdraw ({fmt(a.myBid)})</Button>
                )}
              </CardContent></Card>
            ))}
          </div>
        )
      ) : tab === 'quotes' ? (
        quotes.length === 0 ? <EmptyState title="No quotes submitted" description="Your submitted quotations will appear here." /> : (
          <div className="space-y-3">
            {quotes.map((q) => (
              <Card key={q.id}><CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="font-semibold">{q.rfqTitle} ({q.rfqNumber})</p>
                  <p className="text-sm text-slate-600">{fmt(q.grandTotal)} · Delivery {q.deliveryDate}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{q.status}</Badge>
                  {(q.status === 'SUBMITTED' || q.status === 'SHORTLISTED') && (
                    <Button size="sm" variant="outline" onClick={() => void runAction(() => supplierApi.withdrawQuote(q.id).then(() => undefined), 'Quote withdrawn.')}>Withdraw</Button>
                  )}
                </div>
              </CardContent></Card>
            ))}
          </div>
        )
      ) : tab === 'orders' ? (
        orders.length === 0 ? <EmptyState title="No purchase orders yet" description="Orders awarded by societies appear here." /> : (
          <div className="space-y-3">
            {orders.map((po) => (
              <Card key={po.id}><CardContent className="space-y-2 p-5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{po.poNumber}</span>
                  <Badge variant={po.status === 'FULFILLED' ? 'success' : 'warning'}>{po.status}</Badge>
                </div>
                <p className="text-sm text-slate-600">{fmt(po.grandTotal)} · Deliver to {po.deliveryAddress} by {po.deliveryDeadline}</p>
                {po.status === 'SENT' && (
                  <Button size="sm" disabled={busy} onClick={() => void runAction(() => supplierApi.acknowledge(po.id).then(() => undefined), 'Purchase order acknowledged.')}>Confirm Order</Button>
                )}
              </CardContent></Card>
            ))}
          </div>
        )
      ) : tab === 'catalogue' ? (
        <div className="space-y-4">
          <Card><CardContent className="space-y-3 p-5">
            <h3 className="font-semibold">Add Wholesale Product</h3>
            <form className="grid gap-3 sm:grid-cols-4" onSubmit={(e) => void handleCreateProduct(e)}>
              <Input placeholder="Product name *" required value={prodName} onChange={(e) => setProdName(e.target.value)} />
              <Input placeholder="Unit" value={prodUnit} onChange={(e) => setProdUnit(e.target.value)} />
              <Input type="number" placeholder="Wholesale price ₹ *" required value={prodPrice} onChange={(e) => setProdPrice(e.target.value)} />
              <Input type="number" placeholder="MOQ" value={prodMoq} onChange={(e) => setProdMoq(e.target.value)} />
              <Button className="sm:col-span-4 w-fit" type="submit" disabled={busy}>Add Product</Button>
            </form>
          </CardContent></Card>
          <div className="grid gap-3 md:grid-cols-2">
            {products.map((p) => (
              <Card key={p.id}><CardContent className="flex items-center justify-between p-4">
                <div>
                  <p className="font-semibold">{p.name}</p>
                  <p className="text-sm text-slate-600">{fmt(p.wholesalePrice)} / {p.unit} · MOQ {p.moq}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => void runAction(() => supplierApi.updateProduct(p.id, { inStock: !p.inStock }).then(() => undefined), 'Stock updated.')}>
                  {p.inStock ? 'In Stock' : 'Out of Stock'}
                </Button>
              </CardContent></Card>
            ))}
          </div>
        </div>
      ) : (
        feedback.length === 0 ? <EmptyState title="No performance feedback yet" description="Delivery ratings and notes from societies appear here." /> : (
          <div className="space-y-3">
            {feedback.map((f) => (
              <Card key={f.id}><CardContent className="space-y-2 p-4">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{f.eventType.replaceAll('_', ' ')}</span>
                  <span className="text-xs text-slate-500">{new Date(f.createdAt).toLocaleDateString()}</span>
                </div>
                {f.notes && <p className="text-sm text-slate-600">{f.notes}</p>}
                {f.supplierResponse ? (
                  <p className="text-sm text-emerald-700">Your reply: {f.supplierResponse}</p>
                ) : (
                  <div className="flex gap-2">
                    <Input placeholder="Respond or clarify facts..." value={replyText[f.id] || ''} onChange={(e) => setReplyText((prev) => ({ ...prev, [f.id]: e.target.value }))} />
                    <Button size="sm" disabled={busy || !replyText[f.id]} onClick={() => void runAction(() => supplierApi.respondPerformance(f.id, replyText[f.id]).then(() => undefined), 'Response saved.')}>Reply</Button>
                  </div>
                )}
              </CardContent></Card>
            ))}
          </div>
        )
      )}
    </div>
  );
}
