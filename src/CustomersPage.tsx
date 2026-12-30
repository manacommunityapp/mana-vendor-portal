import { useEffect, useState } from 'react';
import { createVendorCommerceApi, type PageResponse, type VendorCustomerSummary } from '@manacommunityapp/api-sdk';
import { Button, Card, CardContent, CardHeader, CardTitle, DataTable, EmptyState, NotificationBanner, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { formatDateTime } from './lib/format';

const commerce = createVendorCommerceApi(api);

const columns: DataTableColumn<VendorCustomerSummary>[] = [
  {
    key: 'customer',
    header: 'Buyer Name / User ID',
    cell: (row) => (
      <span className="font-semibold text-[var(--foreground)]">
        {row.buyerName || `User #${row.buyerId}`}
        {row.buyerName ? (
          <span className="ml-2 font-mono text-xs font-normal text-[var(--muted-foreground)]">#{row.buyerId}</span>
        ) : null}
      </span>
    ),
  },
  {
    key: 'orders',
    header: 'Order Count',
    align: 'right',
    cell: (row) => <span className="font-mono text-xs tabular-nums">{row.orderCount.toLocaleString('en-IN')}</span>,
  },
  {
    key: 'lastOrder',
    header: 'Most Recent Order',
    align: 'right',
    cell: (row) => <span className="text-xs text-[var(--muted-foreground)] tabular-nums">{formatDateTime(row.latestOrderAt)}</span>,
  },
];

export default function CustomersPage() {
  const [result, setResult] = useState<PageResponse<VendorCustomerSummary> | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setResult(null);
    commerce
      .getCustomers(pageIndex, 25)
      .then((page) => {
        if (active) {
          setResult(page);
          setError('');
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load customer summaries.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [pageIndex, version]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Customers"
        description="Paginated buyer summaries showing order counts and most recent order dates."
        actions={
          <Button variant="outline" className="min-h-[44px]" disabled={loading} onClick={() => setVersion((current) => current + 1)}>
            {error ? 'Retry' : 'Refresh'}
          </Button>
        }
      />

      <NotificationBanner variant="info" title="Privacy protection">
        Buyer contact details (phone numbers, email addresses, and unit numbers) are not included in customer summaries. Use the Orders module for active delivery coordination.
      </NotificationBanner>

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}

      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between border-b border-[var(--border)] pb-4">
          <CardTitle className="text-lg">Buyer Summaries</CardTitle>
          <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
            {result ? `${result.totalElements.toLocaleString('en-IN')} buyers total` : ''}
          </span>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="grid min-h-40 place-items-center">
              <Spinner label="Loading customer summaries" />
            </div>
          ) : error ? (
            <p className="p-6 text-sm text-[var(--muted-foreground)]">This list could not be loaded. Use Retry to request it again.</p>
          ) : (
            <>
              <DataTable
                caption="Seller customer summaries"
                columns={columns}
                rows={result?.content ?? []}
                getRowId={(row) => row.buyerId}
                className="rounded-none border-0"
                emptyState={<EmptyState title="No customers yet" description="Buyers who have placed orders with your account will appear here." />}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-3 text-sm">
                <span className="text-[var(--muted-foreground)] tabular-nums">
                  {result
                    ? `${result.totalElements.toLocaleString('en-IN')} customers · page ${result.number + 1} of ${Math.max(1, result.totalPages)}`
                    : 'No results'}
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-[44px]"
                    disabled={!result || result.number <= 0}
                    onClick={() => setPageIndex((index) => Math.max(0, index - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-h-[44px]"
                    disabled={!result || result.number + 1 >= result.totalPages}
                    onClick={() => setPageIndex((index) => index + 1)}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
