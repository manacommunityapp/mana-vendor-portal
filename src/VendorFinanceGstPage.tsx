import { useCallback, useEffect, useState } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';

const ext = createPortalModulesApi(api);
type VendorExtTab = 'gst' | 'khata' | 'bookings' | 'group-buying';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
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
        const [summary, invoiceRows] = await Promise.all([
          loads.load('GST totals', ext.getVendorGstSummary(), {}),
          loads.load('GST invoices', ext.listVendorGstInvoices(), []),
        ]);
        setGstSummary(summary);
        setInvoices(invoiceRows);
      } else {
        setGstAccessError(profileRes.reason instanceof Error ? profileRes.reason.message : 'Only a registered vendor can manage GST invoices.');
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

  useEffect(() => { void loadAll(); }, [loadAll]);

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

  return (
    <div className="space-y-6">
      <PageHeader
        title="Vendor GST Billing, Khata Ledger, Bookings & Group-Buy Ops"
        description="Manage GST profile & tax invoices, B2B/B2C Khata parties, direct service bookings, and collective group-buying deals."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}

      <LoadProblemsBanner problems={problems} onRetry={() => void loadAll()} />

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="GST Invoices" value={gstAccessError ? 'Unavailable' : countOf(problems, invoices.length, 'GST invoices')} helper={`Taxable: INR ${textOf(gstSummary, 'totalTaxableAmount', 'totalSales')}`} />
        <StatCard label="Khata Parties" value={countOf(problems, khataParties.length, 'khata parties')} helper={`Receivable: INR ${textOf(khataStats, 'totalReceivable')}`} />
        <StatCard label="Customer Bookings" value={countOf(problems, bookings.length, 'customer bookings')} />
        <StatCard label="Group-Buy Deals" value={countOf(problems, deals.length, 'group-buy deals')} helper={`Settlements: ${countOf(problems, settlements.length, 'group-buy settlements')}`} />
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            ['gst', 'GST Profile & Invoices'],
            ['khata', 'Vendor Khata Ledger'],
            ['bookings', 'Customer Bookings'],
            ['group-buying', 'Group-Buy Deals & Payouts'],
          ] as Array<[VendorExtTab, string]>
        ).map(([id, label]) => (
          <Button key={id} variant={tab === id ? 'primary' : 'outline'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading vendor GST & ledger workflows" /></div> : null}

      {!loading && tab === 'gst' && (
        <div className="space-y-4">
          {gstAccessError ? (
            <NotificationBanner variant="info">GST billing requires a registered vendor account in this community ({gstAccessError}).</NotificationBanner>
          ) : null}
          <Card>
            <CardHeader><CardTitle>GSTIN & Invoice Issuance</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Input placeholder="GSTIN" value={gstin} onChange={(e) => setGstin(e.target.value)} className="max-w-xs" />
                <Button variant="outline" disabled={busy || !gstin.trim()} onClick={() => void runAction('GST profile updated.', () => ext.updateVendorGstProfile({ ...gstProfile, gstin: gstin.trim() }))}>Update GST Profile</Button>
              </div>
              <div className="flex flex-wrap gap-2">
                <Input placeholder="Customer / Community name" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} className="max-w-xs" />
                <Input type="number" placeholder="Invoice total INR" value={invoiceAmt} onChange={(e) => setInvoiceAmt(e.target.value)} className="max-w-xs" />
                <Button disabled={busy || !buyerName.trim()} onClick={() => void runAction('Tax invoice generated.', async () => {
                  await ext.createVendorGstInvoice({ customerName: buyerName.trim(), totalAmount: Number(invoiceAmt) || 0 });
                  setBuyerName(''); setInvoiceAmt('');
                })}>Create Tax Invoice</Button>
              </div>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {invoices.map((inv, idx) => (
              <Card key={String(inv.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <div><p className="font-semibold">{textOf(inv, 'invoiceNumber', 'customerName')}</p><p className="text-xs text-slate-500">INR {textOf(inv, 'totalAmount', 'amount')} · {textOf(inv, 'status')}</p></div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Invoice marked settled.', () => ext.markVendorGstInvoicePaid(String(inv.id ?? idx)))}>Mark Paid</Button>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'khata' && (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Add Khata Customer / Distributor</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Input placeholder="Party name" value={khataParty} onChange={(e) => setKhataParty(e.target.value)} className="max-w-xs" />
              <Button disabled={busy || !khataParty.trim()} onClick={() => void runAction('Khata party added.', async () => {
                await ext.createVendorKhataParty({ name: khataParty.trim() });
                setKhataParty('');
              })}>Add Party</Button>
            </CardContent>
          </Card>
          <div className="grid gap-3 md:grid-cols-2">
            {khataParties.map((kp, idx) => (
              <Card key={String(kp.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
                <span>{textOf(kp, 'name', 'partyName')}</span>
                <Badge>INR {textOf(kp, 'balance')}</Badge>
              </CardContent></Card>
            ))}
          </div>
        </div>
      )}

      {!loading && tab === 'bookings' && (
        <div className="grid gap-3 md:grid-cols-2">
          {problems.failed.has('customer bookings') ? null : bookings.length === 0 ? <EmptyState title="No bookings yet" description="Scheduled service and product appointments appear here." /> : bookings.map((b, idx) => (
            <Card key={String(b.id ?? idx)}><CardContent className="flex items-center justify-between p-4 text-sm">
              <div><p className="font-semibold">{textOf(b, 'serviceName', 'customerName')}</p><p className="text-xs text-slate-500">{textOf(b, 'scheduledAt', 'status')}</p></div>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Booking confirmed.', () => ext.updateVendorBookingStatus(String(b.id ?? idx), { status: 'CONFIRMED' }))}>Confirm</Button>
            </CardContent></Card>
          ))}
        </div>
      )}

      {!loading && tab === 'group-buying' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Active Group-Buy Deals</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {deals.length === 0 ? <EmptyState title="No group-buy deals" description="Bulk discounted offers appear here." /> : deals.map((d, idx) => (
                <div key={String(d.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <span>{textOf(d, 'title', 'productName')}</span>
                  <Badge>INR {textOf(d, 'dealPrice')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Group-Buy Settlements</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {settlements.length === 0 ? <EmptyState title="No settlements yet" description="Completed group-buying disbursements appear here." /> : settlements.map((s, idx) => (
                <div key={String(s.id ?? idx)} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                  <span>Batch #{textOf(s, 'id', 'dealId')}</span>
                  <Badge variant="success">INR {textOf(s, 'amount', 'netAmount')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
