import { useEffect, useState } from 'react';
import { createMarketplaceApi, type PageResponse, type VendorSettlementSummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, DataTable, EmptyState, NotificationBanner, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { formatDate, formatInr, humanizeEnum, statusBadgeVariant } from './lib/format';

const marketplace = createMarketplaceApi(api);

const columns: DataTableColumn<VendorSettlementSummary>[] = [
  {
    key: 'reference',
    header: 'Settlement Ref / Order',
    cell: (row) => (
      <>
        <span className="font-mono text-xs font-semibold text-[var(--foreground)]">{row.reference}</span>
        <span className="block font-mono text-xs text-[var(--muted-foreground)]">Order {row.orderNumber}</span>
      </>
    ),
  },
  {
    key: 'gross',
    header: 'Gross Amount',
    align: 'right',
    cell: (row) => <span className="font-mono text-xs tabular-nums">{formatInr(row.grossAmount)}</span>,
  },
  {
    key: 'fees',
    header: 'Fees / Tax',
    align: 'right',
    cell: (row) => (
      <span className="font-mono text-xs text-[var(--muted-foreground)] tabular-nums">
        {formatInr(row.platformFee)} / {formatInr(row.taxDeduction)}
      </span>
    ),
  },
  {
    key: 'net',
    header: 'Net Payout',
    align: 'right',
    cell: (row) => (
      <span className={`font-mono text-sm font-bold tabular-nums ${row.status === 'SETTLED' ? 'text-emerald-700' : 'text-[var(--foreground)]'}`}>
        {formatInr(row.netPayoutAmount)}
      </span>
    ),
  },
  {
    key: 'method',
    header: 'Payout Mode',
    cell: (row) => <span className="text-xs">{humanizeEnum(row.payoutMode)}</span>,
  },
  {
    key: 'status',
    header: 'Status',
    cell: (row) => <Badge variant={statusBadgeVariant(row.status)}>{humanizeEnum(row.status) || 'Unknown'}</Badge>,
  },
  {
    key: 'date',
    header: 'Created / Settled',
    align: 'right',
    cell: (row) => (
      <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
        {formatDate(row.createdAt)}
        <span className="block">{row.settledAt ? formatDate(row.settledAt) : 'Pending settlement'}</span>
      </span>
    ),
  },
];

export default function SettlementsPage() {
  const [result, setResult] = useState<PageResponse<VendorSettlementSummary> | null>(null);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setResult(null);
    marketplace
      .getMySettlements(pageIndex, 25)
      .then((page) => {
        if (active) {
          setResult(page);
          setError('');
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load settlements.');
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
        title="Settlements"
        description="Read-only ledger of gross order totals, platform fees/tax, and net payouts."
        actions={
          <Button variant="outline" className="min-h-[44px]" disabled={loading} onClick={() => setVersion((current) => current + 1)}>
            {error ? 'Retry' : 'Refresh'}
          </Button>
        }
      />

      <NotificationBanner variant="info" title="Read-only settlement ledger">
        Payouts are processed automatically on Mana&apos;s settlement cycle. Manual payout requests or edits are not available in this portal.
      </NotificationBanner>

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}

      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between border-b border-[var(--border)] pb-4">
          <CardTitle className="text-lg">Settlement History</CardTitle>
          <span className="text-xs text-[var(--muted-foreground)]">Amounts in INR (₹)</span>
        </CardHeader>
        <CardContent className="p-0">
          {loading ? (
            <div className="grid min-h-40 place-items-center">
              <Spinner label="Loading your settlements" />
            </div>
          ) : error ? (
            <p className="p-6 text-sm text-[var(--muted-foreground)]">This list could not be loaded. Use Retry to request it again.</p>
          ) : (
            <>
              <DataTable
                caption="Seller marketplace settlements"
                columns={columns}
                rows={result?.content ?? []}
                getRowId={(row) => row.id}
                className="rounded-none border-0"
                emptyState={<EmptyState title="No settlements found" description="Marketplace settlement records will appear after eligible orders." />}
              />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-5 py-3 text-sm">
                <span className="text-[var(--muted-foreground)] tabular-nums">
                  {result
                    ? `${result.totalElements.toLocaleString('en-IN')} records · page ${result.number + 1} of ${Math.max(1, result.totalPages)}`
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
