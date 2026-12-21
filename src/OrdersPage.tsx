import { useEffect, useState, type FormEvent } from 'react';
import { createMarketplaceApi, type MarketplaceOrder } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, EmptyState, Input, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const marketplace = createMarketplaceApi(api);
const money = (value: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value);
const dateLabel = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString(); };
const isPaidOrCash = (order: MarketplaceOrder) => order.paymentMode === 'CASH_ON_HANDOVER' || order.paymentStatus === 'PAID';

function actionsFor(order: MarketplaceOrder): string[] {
  const cash = order.paymentMode === 'CASH_ON_HANDOVER';
  const paid = order.paymentStatus === 'PAID';
  const cancellable = ['PENDING', 'CONFIRMED', 'PROCESSING'].includes(order.status) && (!paid || cash);
  const actions: string[] = [];
  if (isPaidOrCash(order)) {
    if (order.status === 'PENDING') actions.push('CONFIRMED');
    if (order.status === 'CONFIRMED') actions.push('PROCESSING', 'SHIPPED');
    if (order.status === 'PROCESSING') actions.push('SHIPPED');
    if (order.status === 'DELIVERED') actions.push('COMPLETED');
  }
  if (cancellable) actions.push('CANCELLED');
  return actions;
}
export default function OrdersPage() {
  const [orders, setOrders] = useState<MarketplaceOrder[]>([]);
  const [pageIndex, setPageIndex] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [pins, setPins] = useState<Record<number, string>>({});
  const [error, setError] = useState('');

  async function refresh() {
    setLoading(true);
    try {
      const result = await marketplace.getMySales(pageIndex, 10);
      setOrders(result.content); setTotalPages(result.totalPages); setTotalElements(result.totalElements); setError('');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not load your seller orders.'); }
    finally { setLoading(false); }
  }
  useEffect(() => { void refresh(); }, [pageIndex]);

  async function update(order: MarketplaceOrder, status: string) {
    if (status === 'CANCELLED' && !window.confirm('Cancel this seller order?')) return;
    setBusyId(order.id); setError('');
    try { const changed = await marketplace.updateOrderStatus(order.id, status); setOrders((items) => items.map((item) => item.id === changed.id ? changed : item)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update the order.'); }
    finally { setBusyId(null); }
  }
  async function verifyPin(event: FormEvent<HTMLFormElement>, order: MarketplaceOrder) {
    event.preventDefault(); const otp = (pins[order.id] ?? '').trim();
    if (!otp) { setError('Enter the handover PIN supplied by the buyer.'); return; }
    setBusyId(order.id); setError('');
    try { const changed = await marketplace.verifyHandoverPin(order.id, otp); setOrders((items) => items.map((item) => item.id === changed.id ? changed : item)); setPins((current) => ({ ...current, [order.id]: '' })); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not verify the handover PIN.'); }
    finally { setBusyId(null); }
  }

  return <div className="space-y-5">
    <PageHeader title="Orders" description="Review sales in your current community and move each order through the allowed fulfilment steps." actions={<Button variant="outline" disabled={loading || busyId !== null} onClick={() => void refresh()}>Refresh</Button>} />
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
    <Card><CardContent className="p-0">{loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading seller orders" /></div> : orders.length === 0 ? <EmptyState title="No sales found" description="Marketplace purchases for your vendor account will appear here." /> : <div className="divide-y divide-slate-200">{orders.map((order) => <article key={order.id} className="space-y-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-semibold">Order {order.orderNumber}</p><p className="text-sm text-slate-500">Buyer: {order.buyer.fullName} · {dateLabel(order.createdAt)}</p></div><div className="flex gap-2"><Badge variant={order.status === 'COMPLETED' ? 'success' : order.status === 'CANCELLED' || order.status === 'REFUNDED' ? 'danger' : 'warning'}>{order.status.replaceAll('_', ' ')}</Badge>{order.paymentStatus ? <Badge variant={order.paymentStatus === 'PAID' ? 'success' : order.paymentStatus === 'FAILED' || order.paymentStatus === 'REFUNDED' ? 'danger' : 'warning'}>{order.paymentStatus}</Badge> : null}</div></div>
      <ul className="space-y-1 text-sm">{order.items.map((item) => <li key={item.id}>{item.quantity} × {item.listingTitle} ({money(item.unitPrice)} each)</li>)}</ul>
      <div className="flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-3 text-sm"><span className="text-slate-500">{order.deliveryMethod?.replaceAll('_', ' ') || 'Delivery'} · {order.paymentMode?.replaceAll('_', ' ') || 'Payment method not returned'}</span><strong>Total {money(order.totalAmount)}</strong></div>
      {order.paymentStatus === 'PAID' && order.paymentMode !== 'CASH_ON_HANDOVER' && ['PENDING', 'CONFIRMED', 'PROCESSING'].includes(order.status) ? <p className="text-xs text-slate-600">Online payment received. Contact support for refund or cancellation.</p> : null}
      {actionsFor(order).length || order.status === 'SHIPPED' ? <div className="flex flex-wrap items-end gap-2">{actionsFor(order).map((status) => <Button key={status} size="sm" variant={status === 'CANCELLED' ? 'danger' : 'primary'} disabled={busyId !== null} onClick={() => void update(order, status)}>{status === 'CANCELLED' ? 'Cancel order' : `Mark ${status.toLowerCase()}`}</Button>)}{order.status === 'SHIPPED' ? <form className="flex items-end gap-2" onSubmit={(event) => void verifyPin(event, order)}><label className="space-y-1 text-xs font-medium">Buyer handover PIN<Input inputMode="numeric" autoComplete="one-time-code" value={pins[order.id] ?? ''} onChange={(event) => setPins((current) => ({ ...current, [order.id]: event.target.value }))} /></label><Button type="submit" size="sm" disabled={busyId !== null}>Confirm handover</Button></form> : null}</div> : null}
    </article>)}</div>}{!loading && totalPages > 1 ? <div className="flex items-center justify-between border-t border-slate-200 p-4 text-sm"><span>{totalElements.toLocaleString()} orders · page {pageIndex + 1} of {totalPages}</span><div className="flex gap-2"><Button variant="outline" size="sm" disabled={busyId !== null || pageIndex === 0} onClick={() => setPageIndex((value) => Math.max(0, value - 1))}>Previous</Button><Button variant="outline" size="sm" disabled={busyId !== null || pageIndex + 1 >= totalPages} onClick={() => setPageIndex((value) => value + 1)}>Next</Button></div></div> : null}</CardContent></Card>
  </div>;
}
