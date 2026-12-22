import { useEffect, useState } from 'react';
import { createVendorCommerceApi, type PageResponse, type VendorCustomerSummary } from '@manacommunityapp/api-sdk';
import { Button, Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const commerce = createVendorCommerceApi(api);
const columns: DataTableColumn<VendorCustomerSummary>[] = [
  { key: 'customer', header: 'Customer', cell: (row) => <span className="font-medium">{row.buyerName || `User #${row.buyerId}`}</span> },
  { key: 'orders', header: 'Orders', cell: (row) => row.orderCount.toLocaleString() },
  { key: 'lastOrder', header: 'Most recent order', cell: (row) => { const date = new Date(row.latestOrderAt); return Number.isNaN(date.getTime()) ? row.latestOrderAt : date.toLocaleString(); } },
];
export default function CustomersPage() {
  const [result, setResult] = useState<PageResponse<VendorCustomerSummary> | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);
  useEffect(() => { let active = true; setLoading(true); setError(''); setResult(null); commerce.getCustomers(pageIndex, 25).then((page) => { if (active) { setResult(page); setError(''); } }).catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load customer summaries.'); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [pageIndex, version]);
  return <div className="space-y-5"><PageHeader title="Customers" description="Buyer summaries from orders placed with your account in the selected community. Contact details are not included." actions={<Button variant="outline" disabled={loading} onClick={() => setVersion((current) => current + 1)}>{error ? 'Retry' : 'Refresh'}</Button>} />{error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}<Card><CardContent className="p-0">{loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading customer summaries" /></div> : error ? <p className="p-6 text-sm text-slate-600">This list could not be loaded. Use Retry to request it again.</p> : <><DataTable caption="Seller customer summaries" columns={columns} rows={result?.content ?? []} getRowId={(row) => row.buyerId} emptyState={<EmptyState title="No customers yet" description="Buyers who have placed orders with your account will appear here." />} /><div className="flex items-center justify-between border-t border-slate-200 p-4 text-sm"><span>{result ? `${result.totalElements.toLocaleString()} customers · page ${result.number + 1} of ${Math.max(1, result.totalPages)}` : 'No results'}</span><div className="flex gap-2"><button className="rounded border px-3 py-1 disabled:opacity-50" disabled={!result || result.number <= 0} onClick={() => setPageIndex((index) => Math.max(0, index - 1))}>Previous</button><button className="rounded border px-3 py-1 disabled:opacity-50" disabled={!result || result.number + 1 >= result.totalPages} onClick={() => setPageIndex((index) => index + 1)}>Next</button></div></div></>}</CardContent></Card></div>;
}
