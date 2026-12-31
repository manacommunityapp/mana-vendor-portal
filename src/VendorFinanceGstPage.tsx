import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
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
  StatCard,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { formatDateTime, formatInr, humanizeEnum, statusBadgeVariant } from './lib/format';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';

const ext = createPortalModulesApi(api);
type VendorExtTab = 'gst' | 'khata' | 'bookings' | 'group-buying';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

export default function VendorFinanceGstPage() {
  const [tab, setTab] = useState<VendorExtTab>('gst');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [problems, setProblems] = useState(NO_PROBLEMS);

  const [gstProfile, setGstProfile] = useState<PortalRecord>({});
  const [gstSummary, setGstSummary] = useState<PortalRecord>({});
  const [invoices, setInvoices] = useState<PortalRecord[]>([]);
  const [khataParties, setKhataParties] = useState<PortalRecord[]>([]);
  const [khataStats, setKhataStats] = useState<PortalRecord>({});
  const [bookings, setBookings] = useState<PortalRecord[]>([]);
  const [deals, setDeals] = useState<PortalRecord[]>([]);
  const [settlements, setSettlements] = useState<PortalRecord[]>([]);

  const [gstin, setGstin] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [invoiceAmt, setInvoiceAmt] = useState('');
  const [legalName, setLegalName] = useState('');
  const [itemName, setItemName] = useState('');
  const [gstRate, setGstRate] = useState('0');
  const [khataParty, setKhataParty] = useState('');

  const [gstAccessError, setGstAccessError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setGstAccessError('');
    try {
      const loads = trackLoads();
      const [[profileRes], parties, stats, bookingRows, dealRows, settlementRows] = await Promise.all([
        Promise.allSettled([ext.getVendorGstProfile()]),
        loads.load('khata parties', ext.listVendorKhataParties(), []),
        loads.load('khata totals', ext.getVendorKhataStats(), {}),
        loads.load('customer bookings', ext.listVendorBookings(), []),
        loads.load('group-buy deals', ext.listVendorGroupBuyDeals(), []),
        loads.load('group-buy settlements', ext.listVendorGroupBuySettlements(), []),
      ]);
      if (profileRes.status === 'fulfilled') {
        setGstProfile(profileRes.value);
        if (profileRes.value.gstin) setGstin(String(profileRes.value.gstin));
        if (profileRes.value.legalName) setLegalName(String(profileRes.value.legalName));
        const [summary, invoiceRows] = await Promise.all([
          loads.load('GST totals', ext.getVendorGstSummary(), {}),
          loads.load('GST invoices', ext.listVendorGstInvoices(), []),
        ]);
        setGstSummary(summary);
        setInvoices(invoiceRows);
      } else {
        setGstAccessError(
          profileRes.reason instanceof Error ? profileRes.reason.message : 'Only a registered vendor can manage GST invoices.',
        );
      }
      setKhataParties(parties);
      setKhataStats(stats);
      setBookings(bookingRows);
      setDeals(dealRows);
      setSettlements(settlementRows);
      setProblems(loads.problems());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function runAction(msg: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: msg });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setBusy(false);
    }
  }

  function handleUpdateGst(event: FormEvent) {
    event.preventDefault();
    if (!gstin.trim() || !legalName.trim()) return;
    const number = gstin.trim().toUpperCase();
    // The first two digits of a GSTIN are the state it is registered in.
    void runAction('GST profile updated.', () =>
      ext.updateVendorGstProfile({ ...gstProfile, legalName: legalName.trim(), gstin: number, stateCode: number.slice(0, 2) }),
    );
  }

  function handleCreateInvoice(event: FormEvent) {
    event.preventDefault();
    if (!buyerName.trim() || !itemName.trim()) return;
    void runAction('Tax invoice generated.', async () => {
      await ext.createVendorGstInvoice({
        buyerName: buyerName.trim(),
        lines: [{ description: itemName.trim(), quantity: 1, rate: Number(invoiceAmt) || 0, gstRate: gstProfile.gstRegistered ? Number(gstRate) : 0 }],
      });
      setBuyerName('');
      setItemName('');
      setInvoiceAmt('');
    });
  }

  function handleAddKhataParty(event: FormEvent) {
    event.preventDefault();
    if (!khataParty.trim()) return;
    void runAction('Khata party added.', async () => {
      await ext.createVendorKhataParty({ name: khataParty.trim() });
      setKhataParty('');
    });
  }

  const taxableRaw = gstSummary.totalTaxableAmount ?? gstSummary.totalSales;
  const receivableRaw = khataStats.totalReceivable;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendor GST Billing, Khata Ledger, Bookings & Group-Buy Ops"
        description="Manage GSTIN tax invoices, Khata party receivables, customer service bookings, and group-buy payouts."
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

      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="GST Invoices"
          value={<span className="tabular-nums">{gstAccessError ? 'Unavailable' : countOf(problems, invoices.length, 'GST invoices')}</span>}
          helper={taxableRaw != null ? `Taxable: ${formatInr(Number(taxableRaw))}` : undefined}
        />
        <StatCard
          label="Khata Parties"
          value={<span className="tabular-nums">{countOf(problems, khataParties.length, 'khata parties')}</span>}
          helper={receivableRaw != null ? `Receivable: ${formatInr(Number(receivableRaw))}` : undefined}
        />
        <StatCard
          label="Customer Bookings"
          value={<span className="tabular-nums">{countOf(problems, bookings.length, 'customer bookings')}</span>}
        />
        <StatCard
          label="Group-Buy Deals"
          value={<span className="tabular-nums">{countOf(problems, deals.length, 'group-buy deals')}</span>}
          helper={`Settlements: ${countOf(problems, settlements.length, 'group-buy settlements')}`}
        />
      </div>

      <div role="tablist" aria-label="Finance and GST modules" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
        {(
          [
            ['gst', 'GST Profile & Invoices'],
            ['khata', 'Vendor Khata Ledger'],
            ['bookings', 'Customer Bookings'],
            ['group-buying', 'Group-Buy Deals & Payouts'],
          ] as Array<[VendorExtTab, string]>
        ).map(([id, label]) => {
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
            <Spinner label="Loading vendor GST & ledger workflows" />
          </CardContent>
        </Card>
      ) : null}

      {!loading && tab === 'gst' && (
        <div className="space-y-4">
          {gstAccessError ? (
            <NotificationBanner variant="info">
              GST billing requires a registered vendor account in this community ({gstAccessError}).
            </NotificationBanner>
          ) : null}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="space-y-6">
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">GST Profile</CardTitle>
                </CardHeader>
                <CardContent>
                  <form className="space-y-4" onSubmit={handleUpdateGst}>
                    <div className="space-y-1.5">
                      <Label htmlFor="gst-legal-name">Legal business name</Label>
                      <Input
                        id="gst-legal-name"
                        className="min-h-[44px]"
                        maxLength={150}
                        required
                        value={legalName}
                        onChange={(e) => setLegalName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="gstin-input">GSTIN (15-character)</Label>
                      <Input
                        id="gstin-input"
                        className="min-h-[44px] font-mono uppercase"
                        placeholder="29AABCS1429B1Z5"
                        value={gstin}
                        onChange={(e) => setGstin(e.target.value)}
                      />
                    </div>
                    <Button type="submit" variant="outline" className="min-h-[44px] w-full" disabled={busy || !gstin.trim() || !legalName.trim()}>
                      Update GSTIN
                    </Button>
                  </form>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Create Tax Invoice</CardTitle>
                </CardHeader>
                <CardContent>
                  <form className="space-y-4" onSubmit={handleCreateInvoice}>
                    <div className="space-y-1.5">
                      <Label htmlFor="inv-party">Customer / Community *</Label>
                      <Input
                        id="inv-party"
                        className="min-h-[44px]"
                        placeholder="Customer or society name"
                        required
                        value={buyerName}
                        onChange={(e) => setBuyerName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="inv-item">Item or service *</Label>
                      <Input
                        id="inv-item"
                        className="min-h-[44px]"
                        maxLength={200}
                        required
                        value={itemName}
                        onChange={(e) => setItemName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="inv-total">Price before GST (₹ INR) *</Label>
                      <Input
                        id="inv-total"
                        className="min-h-[44px] font-mono tabular-nums"
                        type="number"
                        min="0"
                        step="0.01"
                        placeholder="0.00"
                        required
                        value={invoiceAmt}
                        onChange={(e) => setInvoiceAmt(e.target.value)}
                      />
                    </div>
                    {gstProfile.gstRegistered ? (
                      <div className="space-y-1.5">
                        <Label htmlFor="inv-gst-rate">GST rate</Label>
                        <select
                          id="inv-gst-rate"
                          className="min-h-[44px] w-full rounded-md border border-[var(--border)] bg-[var(--card)] px-3 text-sm"
                          value={gstRate}
                          onChange={(e) => setGstRate(e.target.value)}
                        >
                          {['0', '0.25', '3', '5', '12', '18', '28'].map((rate) => <option key={rate} value={rate}>{rate}%</option>)}
                        </select>
                      </div>
                    ) : (
                      <p className="text-xs text-[var(--muted-foreground)]">Without a GSTIN this is issued as a bill of supply, with no GST charged.</p>
                    )}
                    <Button type="submit" className="min-h-[44px] w-full" loading={busy} disabled={!buyerName.trim() || !itemName.trim()}>
                      Issue tax invoice
                    </Button>
                  </form>
                </CardContent>
              </Card>
            </div>

            <Card className="lg:col-span-2">
              <CardHeader>
                <CardTitle className="text-lg">Tax Invoices ({invoices.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {invoices.length === 0 ? (
                  <EmptyState title="No GST invoices yet" description="Issued tax invoices for community buyers appear here." />
                ) : (
                  <div className="divide-y divide-[var(--border)]">
                    {invoices.map((inv, idx) => {
                      const status = textOf(inv, 'status');
                      const amt = inv.grandTotal ?? inv.totalAmount;
                      return (
                        <div key={String(inv.id ?? idx)} className="flex flex-wrap items-center justify-between gap-3 py-3.5 text-sm">
                          <div className="space-y-0.5">
                            <p className="font-mono font-semibold text-[var(--foreground)]">{textOf(inv, 'invoiceNumber', 'buyerName')}</p>
                            <p className="text-xs text-[var(--muted-foreground)]">
                              {inv.buyerName ? `${String(inv.buyerName)} · ` : ''}
                              <span className="font-mono tabular-nums">{amt != null ? formatInr(Number(amt)) : '—'}</span>
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge variant={statusBadgeVariant(status)}>{humanizeEnum(status)}</Badge>
                            {!['PAID', 'CANCELLED'].includes(status.toUpperCase()) ? (
                              <Button
                                size="sm"
                                variant="outline"
                                className="min-h-[44px]"
                                disabled={busy}
                                onClick={() =>
                                  void runAction('Invoice marked settled.', () => ext.markVendorGstInvoicePaid(String(inv.id ?? idx)))
                                }
                              >
                                Mark Paid
                              </Button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {!loading && tab === 'khata' && (
        <div className="grid gap-6 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Add Khata Party</CardTitle>
            </CardHeader>
            <CardContent>
              <form className="space-y-4" onSubmit={handleAddKhataParty}>
                <div className="space-y-1.5">
                  <Label htmlFor="khata-party">Customer / Distributor name *</Label>
                  <Input
                    id="khata-party"
                    className="min-h-[44px]"
                    placeholder="Party name"
                    required
                    value={khataParty}
                    onChange={(e) => setKhataParty(e.target.value)}
                  />
                </div>
                <Button type="submit" className="min-h-[44px] w-full" loading={busy} disabled={!khataParty.trim()}>
                  Add Party
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle className="text-lg">Vendor Khata Ledger</CardTitle>
              {receivableRaw != null ? (
                <span className="font-mono text-sm font-bold text-amber-700 tabular-nums">
                  Receivable: {formatInr(Number(receivableRaw))}
                </span>
              ) : null}
            </CardHeader>
            <CardContent>
              {khataParties.length === 0 ? (
                <EmptyState title="No Khata parties" description="B2B and resident ledger parties appear here." />
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {khataParties.map((kp, idx) => (
                    <div key={String(kp.id ?? idx)} className="flex items-center justify-between gap-3 py-3 text-sm">
                      <span className="font-semibold text-[var(--foreground)]">{textOf(kp, 'name', 'partyName')}</span>
                      <Badge variant="warning" className="font-mono tabular-nums">
                        {kp.balance != null ? formatInr(Number(kp.balance)) : '—'}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'bookings' && (
        <div className="grid gap-4 md:grid-cols-2">
          {problems.failed.has('customer bookings') ? null : bookings.length === 0 ? (
            <div className="md:col-span-2">
              <EmptyState title="No bookings yet" description="Scheduled service and product appointments appear here." />
            </div>
          ) : (
            bookings.map((b, idx) => {
              const status = textOf(b, 'status');
              return (
                <Card key={String(b.id ?? idx)}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5 text-sm">
                    <div className="space-y-1">
                      <p className="font-semibold text-[var(--foreground)]">{textOf(b, 'serviceName', 'customerName')}</p>
                      <p className="text-xs text-[var(--muted-foreground)] tabular-nums">
                        {b.scheduledAt ? formatDateTime(String(b.scheduledAt)) : textOf(b, 'status')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={statusBadgeVariant(status)}>{humanizeEnum(status)}</Badge>
                      {status.toUpperCase() !== 'CONFIRMED' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          className="min-h-[44px]"
                          disabled={busy}
                          onClick={() =>
                            void runAction('Booking confirmed.', () => ext.updateVendorBookingStatus(String(b.id ?? idx), { status: 'CONFIRMED' }))
                          }
                        >
                          Confirm
                        </Button>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      )}

      {!loading && tab === 'group-buying' && (
        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Active Group-Buy Deals</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {deals.length === 0 ? (
                <EmptyState title="No group-buy deals" description="Bulk discounted offers appear here." />
              ) : (
                deals.map((d, idx) => (
                  <div key={String(d.id ?? idx)} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3.5 text-sm">
                    <span className="font-medium text-[var(--foreground)]">{textOf(d, 'title', 'productName')}</span>
                    <Badge variant="primary" className="font-mono tabular-nums">
                      {d.dealPrice != null ? formatInr(Number(d.dealPrice)) : '—'}
                    </Badge>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Group-Buy Settlements</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2.5">
              {settlements.length === 0 ? (
                <EmptyState title="No settlements yet" description="Completed group-buying disbursements appear here." />
              ) : (
                settlements.map((s, idx) => {
                  const amt = s.amount ?? s.netAmount;
                  return (
                    <div key={String(s.id ?? idx)} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3.5 text-sm">
                      <span className="font-mono font-medium">Batch #{textOf(s, 'id', 'dealId')}</span>
                      <Badge variant="success" className="font-mono tabular-nums">
                        {amt != null ? formatInr(Number(amt)) : '—'}
                      </Badge>
                    </div>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
