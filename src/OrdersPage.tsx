import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createMarketplaceApi, type MarketplaceOrder } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, EmptyState, Input, Label, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { ConfirmDialog } from './components/ConfirmDialog';
import { api } from './lib/api';
import { formatDateTime, formatInr, humanizeEnum, statusBadgeVariant } from './lib/format';

const marketplace = createMarketplaceApi(api);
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

function actionLabel(status: string): string {
  if (status === 'CONFIRMED') return 'Confirm order';
  if (status === 'PROCESSING') return 'Mark processing';
  if (status === 'SHIPPED') return 'Mark shipped';
  if (status === 'COMPLETED') return 'Complete order';
  if (status === 'CANCELLED') return 'Cancel order';
  return `Mark ${status.toLowerCase()}`;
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
  const [notice, setNotice] = useState('');
  const [cancelTarget, setCancelTarget] = useState<MarketplaceOrder | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await marketplace.getMySales(pageIndex, 10);
      setOrders(result.content);
      setTotalPages(result.totalPages);
      setTotalElements(result.totalElements);
      setError('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not load your seller orders.');
    } finally {
      setLoading(false);
    }
  }, [pageIndex]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function updateStatus(order: MarketplaceOrder, status: string) {
    setBusyId(order.id);
    setError('');
    setNotice('');
    try {
      const changed = await marketplace.updateOrderStatus(order.id, status);
      setOrders((items) => items.map((item) => (item.id === changed.id ? changed : item)));
      setNotice(`Order ${order.orderNumber} updated to ${humanizeEnum(changed.status)}.`);
      setCancelTarget(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update the order.');
    } finally {
      setBusyId(null);
    }
  }

  async function verifyPin(event: FormEvent<HTMLFormElement>, order: MarketplaceOrder) {
    event.preventDefault();
    const otp = (pins[order.id] ?? '').trim();
    if (!otp) {
      setError('Enter the handover PIN supplied by the buyer.');
      return;
    }
    setBusyId(order.id);
    setError('');
    setNotice('');
    try {
      const changed = await marketplace.verifyHandoverPin(order.id, otp);
      setOrders((items) => items.map((item) => (item.id === changed.id ? changed : item)));
      setPins((current) => ({ ...current, [order.id]: '' }));
      setNotice(`Handover confirmed for order ${order.orderNumber}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not verify the handover PIN.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Orders"
        description="Process buyer orders, confirm handovers with buyer PIN, and track fulfillment states."
        actions={
          <Button variant="outline" className="min-h-[44px]" disabled={loading || busyId !== null} onClick={() => void refresh()}>
            {error ? 'Retry' : 'Refresh'}
          </Button>
        }
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? (
        <NotificationBanner variant="success" onDismiss={() => setNotice('')}>
          {notice}
        </NotificationBanner>
      ) : null}

      {loading ? (
        <Card>
          <CardContent className="grid min-h-48 place-items-center p-6">
            <Spinner label="Loading seller orders" />
          </CardContent>
        </Card>
      ) : orders.length === 0 ? (
        <Card>
          <CardContent className="p-6">
            <EmptyState title="No sales found" description="Marketplace purchases for your vendor account will appear here." />
          </CardContent>
        </Card>
      ) : (
        <section aria-label="Order list" className="space-y-4">
          {orders.map((order) => {
            const nextActions = actionsFor(order);
            const showSupportNote =
              order.paymentStatus === 'PAID' &&
              order.paymentMode !== 'CASH_ON_HANDOVER' &&
              ['PENDING', 'CONFIRMED', 'PROCESSING'].includes(order.status);

            return (
              <Card key={order.id}>
                <CardContent className="space-y-4 p-5 sm:p-6">
                  {/* Order Header */}
                  <div className="flex flex-col justify-between gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-base font-semibold text-[var(--foreground)]">{order.orderNumber}</span>
                      <Badge variant={statusBadgeVariant(order.status)}>{humanizeEnum(order.status)}</Badge>
                      {order.paymentStatus ? (
                        <Badge variant={statusBadgeVariant(order.paymentStatus)}>{humanizeEnum(order.paymentStatus)}</Badge>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="text-xs text-[var(--muted-foreground)] tabular-nums">{formatDateTime(order.createdAt)}</span>
                      <span className="font-mono text-lg font-bold text-[var(--foreground)] tabular-nums">
                        {formatInr(order.totalAmount)}
                      </span>
                    </div>
                  </div>

                  {/* Buyer & Line Items + Actions */}
                  <div className="grid gap-4 lg:grid-cols-3">
                    <div className="space-y-2.5 lg:col-span-2">
                      <p className="text-sm text-[var(--muted-foreground)]">
                        Buyer: <strong className="font-semibold text-[var(--foreground)]">{order.buyer.fullName}</strong>
                        {' · '}
                        {humanizeEnum(order.deliveryMethod) || 'Delivery'}
                        {' · '}
                        {humanizeEnum(order.paymentMode) || 'Payment method not returned'}
                      </p>
                      <ul className="divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--muted)]/45 px-3.5 py-1 text-sm">
                        {order.items.map((item) => (
                          <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                            <span className="text-[var(--foreground)]">
                              {item.quantity} × {item.listingTitle}
                            </span>
                            <span className="font-mono text-xs text-[var(--foreground)] tabular-nums">
                              {formatInr(item.unitPrice)} ea · {formatInr(item.quantity * item.unitPrice)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="flex flex-col justify-between gap-3">
                      {showSupportNote ? (
                        <NotificationBanner variant="info" className="text-xs">
                          Online payment received. Contact support for refund or cancellation.
                        </NotificationBanner>
                      ) : null}

                      {nextActions.length > 0 || order.status === 'SHIPPED' ? (
                        <div className="flex flex-col gap-3 lg:items-end">
                          {nextActions.length > 0 ? (
                            <div className="flex flex-wrap gap-2 lg:justify-end">
                              {nextActions.map((status) => (
                                <Button
                                  key={status}
                                  size="sm"
                                  variant={status === 'CANCELLED' ? 'danger' : 'primary'}
                                  className="min-h-[44px]"
                                  disabled={busyId !== null}
                                  loading={busyId === order.id && status !== 'CANCELLED'}
                                  onClick={() => {
                                    if (status === 'CANCELLED') setCancelTarget(order);
                                    else void updateStatus(order, status);
                                  }}
                                >
                                  {actionLabel(status)}
                                </Button>
                              ))}
                            </div>
                          ) : null}

                          {order.status === 'SHIPPED' ? (
                            <form className="flex w-full flex-col gap-2 sm:flex-row sm:items-end" onSubmit={(event) => void verifyPin(event, order)}>
                              <div className="flex-1 space-y-1">
                                <Label htmlFor={`pin-${order.id}`} className="text-xs">
                                  Buyer handover PIN
                                </Label>
                                <Input
                                  id={`pin-${order.id}`}
                                  inputMode="numeric"
                                  autoComplete="one-time-code"
                                  placeholder="PIN"
                                  className="min-h-[44px] font-mono tabular-nums"
                                  value={pins[order.id] ?? ''}
                                  onChange={(event) => setPins((current) => ({ ...current, [order.id]: event.target.value }))}
                                />
                              </div>
                              <Button type="submit" size="sm" className="min-h-[44px] shrink-0" disabled={busyId !== null} loading={busyId === order.id}>
                                Confirm handover
                              </Button>
                            </form>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </section>
      )}

      {!loading && totalPages > 1 ? (
        <nav
          aria-label="Orders pagination"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm"
        >
          <span className="text-[var(--muted-foreground)] tabular-nums">
            {totalElements.toLocaleString('en-IN')} orders · page {pageIndex + 1} of {totalPages}
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="min-h-[44px]"
              disabled={busyId !== null || pageIndex === 0}
              onClick={() => setPageIndex((value) => Math.max(0, value - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="min-h-[44px]"
              disabled={busyId !== null || pageIndex + 1 >= totalPages}
              onClick={() => setPageIndex((value) => value + 1)}
            >
              Next
            </Button>
          </div>
        </nav>
      ) : null}

      <ConfirmDialog
        open={cancelTarget !== null}
        title={cancelTarget ? `Cancel ${cancelTarget.orderNumber}?` : 'Cancel order?'}
        description="Cancelling this seller order will notify the buyer and release reserved inventory."
        confirmLabel="Confirm cancellation"
        cancelLabel="Keep order"
        variant="danger"
        busy={busyId !== null}
        onConfirm={() => {
          if (cancelTarget) void updateStatus(cancelTarget, 'CANCELLED');
        }}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
