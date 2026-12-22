import { useEffect, useState } from 'react';
import { createMarketplaceApi, type VendorSettlementSummary, type PageResponse } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const marketplace = createMarketplaceApi(api);
const money = (value: number | null | undefined) => value == null ? '—' : new Intl.NumberFormat(undefined, { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value);
const columns: DataTableColumn<VendorSettlementSummary>[] = [
  { key: 'reference', header: 'Settlement', cell: (row) => <><span className="font-medium">{row.reference}</span><span className="block text-xs text-slate-500">Order {row.orderNumber}</span></> },
  { key: 'gross', header: 'Gross', cell: (row) => money(row.grossAmount) },
  { key: 'fees', header: 'Fees / tax', cell: (row) => <>{money(row.platformFee)} / {money(row.taxDeduction)}</> },
  { key: 'net', header: 'Net payout', cell: (row) => <span className="font-semibold">{money(row.netPayoutAmount)}</span> },
  { key: 'method', header: 'Payout mode', cell: (row) => row.payoutMode?.replaceAll('_', ' ') || '—' },
  { key: 'status', header: 'Status', cell: (row) => <Badge variant={row.status === 'SETTLED' ? 'success' : row.status === 'FAILED' || row.status === 'REVERSED' ? 'danger' : 'warning'}>{row.status?.replaceAll('_', ' ') || 'Unknown'}</Badge> },
  { key: 'date', header: 'Created / settled', cell: (row) => <>{new Date(row.createdAt).toLocaleDateString()}<span className="block text-xs text-slate-500">{row.settledAt ? new Date(row.settledAt).toLocaleDateString() : 'Not settled'}</span></> },
];
export default function SettlementsPage() {
  const [result, setResult] = useState<PageResponse<VendorSettlementSummary> | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => { let active = true; setLoading(true); setError(''); setResult(null); marketplace.getMySettlements(pageIndex, 25).then((page) => { if (active) { setResult(page); setError(''); } }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load settlements.'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [pageIndex, version]);
  return <div className="space-y-5"><PageHeader title="Settlements" description="Actual marketplace settlement records for your seller account and selected community." actions={<Button variant="outline" disabled={loading} onClick={() => setVersion((current) => current + 1)}>{error ? 'Retry' : 'Refresh'}</Button>} />{error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}<Card><CardContent className="p-0">{loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading your settlements" /></div> : error ? <p className="p-6 text-sm text-slate-600">This list could not be loaded. Use Retry to request it again.</p> : <><DataTable caption="Seller marketplace settlements" columns={columns} rows={result?.content ?? []} getRowId={(row) => row.id} emptyState={<EmptyState title="No settlements found" description="Marketplace settlement records will appear after eligible orders." />} /><div className="flex items-center justify-between border-t border-slate-200 p-4 text-sm"><span>{result ? `${result.totalElements.toLocaleString()} records · page ${result.number + 1} of ${Math.max(1, result.totalPages)}` : 'No results'}</span><div className="flex gap-2"><button className="rounded border px-3 py-1 disabled:opacity-50" disabled={!result || result.number <= 0} onClick={() => setPageIndex((index) => Math.max(0, index - 1))}>Previous</button><button className="rounded border px-3 py-1 disabled:opacity-50" disabled={!result || result.number + 1 >= result.totalPages} onClick={() => setPageIndex((index) => index + 1)}>Next</button></div></div></>}</CardContent></Card></div>;
}
