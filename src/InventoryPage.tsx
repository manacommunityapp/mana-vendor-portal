import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { createVendorCommerceApi, type VendorCommerceProduct, type VendorCommerceStats, type VendorInventoryBatch } from '@manacommunityapp/api-sdk';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  EmptyState,
  Input,
  Label,
  Modal,
  NotificationBanner,
  PageHeader,
  Spinner,
  StatCard,
  type DataTableColumn,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { formatDate, humanizeEnum, statusBadgeVariant } from './lib/format';

const commerce = createVendorCommerceApi(api);
type VariantRow = { id: string; product: string; name: string; sku: string; available: number; reserved: number; committed: number };
const initialStats: VendorCommerceStats = {
  totalProducts: 0,
  activeProducts: 0,
  outOfStockProducts: 0,
  draftProducts: 0,
  totalInventoryUnits: 0,
  reservedUnits: 0,
  committedUnits: 0,
};

export default function InventoryPage({ canManage = false }: { canManage?: boolean }) {
  const [products, setProducts] = useState<VendorCommerceProduct[]>([]);
  const [batches, setBatches] = useState<VendorInventoryBatch[]>([]);
  const [stats, setStats] = useState<VendorCommerceStats>(initialStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [edit, setEdit] = useState<{ id: string; label: string; value: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const loadInventory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [items, stock, summary] = await Promise.all([
        commerce.getProducts(),
        commerce.getInventoryBatches(),
        commerce.getStats(),
      ]);
      setProducts(items);
      setBatches(stock);
      setStats(summary);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : 'Could not load vendor inventory.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInventory();
  }, [loadInventory]);

  const rows = useMemo(
    () =>
      products.flatMap((product) =>
        (product.variants ?? []).map((variant) => ({
          id: variant.id,
          product: product.name || product.productName || 'Product',
          name: variant.variantName || 'Default variant',
          sku: variant.sku || '—',
          available: variant.availableStock ?? 0,
          reserved: variant.reservedStock ?? 0,
          committed: variant.committedStock ?? 0,
        })),
      ),
    [products],
  );

  async function saveStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!edit) return;
    const availableQty = Number(edit.value);
    if (!Number.isSafeInteger(availableQty) || availableQty < 0) {
      setError('Available quantity must be a non-negative whole number.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      await commerce.setVariantAvailableStock(edit.id, availableQty);
      const previousQty = rows.find((row) => row.id === edit.id)?.available ?? 0;
      setProducts((items) =>
        items.map((product) => ({
          ...product,
          variants: product.variants?.map((variant) =>
            variant.id === edit.id ? { ...variant, availableStock: availableQty } : variant,
          ),
        })),
      );
      setStats((current) => ({
        ...current,
        totalInventoryUnits: current.totalInventoryUnits + availableQty - previousQty,
      }));
      setNotice(`Updated available stock for ${edit.label} to ${availableQty.toLocaleString('en-IN')}.`);
      setEdit(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update available stock.');
    } finally {
      setSaving(false);
    }
  }

  const variantColumns: DataTableColumn<VariantRow>[] = [
    { key: 'product', header: 'Product', cell: (row) => <span className="font-semibold">{row.product}</span> },
    {
      key: 'variant',
      header: 'Variant / SKU',
      cell: (row) => (
        <>
          <span>{row.name}</span>
          <span className="block font-mono text-xs text-[var(--muted-foreground)]">{row.sku}</span>
        </>
      ),
    },
    {
      key: 'available',
      header: 'Available',
      align: 'right',
      cell: (row) => (
        <span className={`font-mono text-xs tabular-nums ${row.available === 0 ? 'font-bold text-red-600' : ''}`}>
          {row.available.toLocaleString('en-IN')}
        </span>
      ),
    },
    {
      key: 'reserved',
      header: 'Reserved',
      align: 'right',
      cell: (row) => <span className="font-mono text-xs text-[var(--muted-foreground)] tabular-nums">{row.reserved.toLocaleString('en-IN')}</span>,
    },
    {
      key: 'committed',
      header: 'Committed',
      align: 'right',
      cell: (row) => <span className="font-mono text-xs text-[var(--muted-foreground)] tabular-nums">{row.committed.toLocaleString('en-IN')}</span>,
    },
    ...(canManage
      ? [
          {
            key: 'action',
            header: 'Action',
            align: 'right' as const,
            cell: (row: VariantRow) => (
              <Button
                size="sm"
                variant={row.available === 0 ? 'primary' : 'outline'}
                onClick={() => setEdit({ id: row.id, label: `${row.product} (${row.name})`, value: String(row.available) })}
              >
                Adjust
              </Button>
            ),
          },
        ]
      : []),
  ];

  const batchColumns: DataTableColumn<VendorInventoryBatch>[] = [
    {
      key: 'product',
      header: 'Product / Variant',
      cell: (row) => (
        <>
          <span className="font-semibold">{row.productName || '—'}</span>
          <span className="block text-xs text-[var(--muted-foreground)]">{row.variantName || '—'}</span>
        </>
      ),
    },
    {
      key: 'batch',
      header: 'Batch',
      cell: (row) => <span className="font-mono text-xs">{row.batchNumber || row.id}</span>,
    },
    {
      key: 'remaining',
      header: 'Remaining Qty',
      align: 'right',
      cell: (row) => (
        <span className="font-mono text-xs tabular-nums">
          {row.remainingQuantity != null ? row.remainingQuantity.toLocaleString('en-IN') : '—'}
        </span>
      ),
    },
    {
      key: 'expiry',
      header: 'Expiry',
      cell: (row) => <span className="text-xs text-[var(--muted-foreground)] tabular-nums">{formatDate(row.expiryDate)}</span>,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (row) => <Badge variant={statusBadgeVariant(row.status)}>{humanizeEnum(row.status)}</Badge>,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Inventory"
        description="Track variant stock levels, reserved/committed quantities, and expiry batches."
        actions={
          <Button variant="outline" className="min-h-[44px]" disabled={loading || saving} onClick={() => void loadInventory()}>
            {error ? 'Retry' : 'Refresh stock'}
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
            <Spinner label="Loading vendor inventory" />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Products" value={<span className="tabular-nums">{stats.totalProducts.toLocaleString('en-IN')}</span>} />
            <StatCard label="Active Products" value={<span className="text-emerald-700 tabular-nums">{stats.activeProducts.toLocaleString('en-IN')}</span>} />
            <StatCard label="Available Units" value={<span className="tabular-nums">{stats.totalInventoryUnits.toLocaleString('en-IN')}</span>} />
            <StatCard
              label="Out-of-Stock Variants"
              value={
                <span className={`tabular-nums ${stats.outOfStockProducts > 0 ? 'text-red-600' : ''}`}>
                  {stats.outOfStockProducts.toLocaleString('en-IN')}
                </span>
              }
            />
          </div>

          <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between border-b border-[var(--border)] pb-4">
              <CardTitle className="text-lg">Variant Inventory</CardTitle>
              <span className="text-xs text-[var(--muted-foreground)]">
                {canManage ? 'Adjust edits absolute available stock' : 'Read-only stock overview'}
              </span>
            </CardHeader>
            <CardContent className="p-0">
              <DataTable
                caption="Vendor inventory by variant"
                columns={variantColumns}
                rows={rows}
                getRowId={(row) => row.id}
                className="rounded-none border-0"
                emptyState={<EmptyState title="No inventory variants" description="Commerce product variants will appear here." />}
              />
            </CardContent>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader className="flex-row items-center justify-between border-b border-[var(--border)] pb-4">
              <CardTitle className="text-lg">Stock Batches &amp; Expiry</CardTitle>
              <span className="text-xs text-[var(--muted-foreground)] tabular-nums">{batches.length} batches</span>
            </CardHeader>
            <CardContent className="p-0">
              <DataTable
                caption="Vendor stock batches"
                columns={batchColumns}
                rows={batches}
                getRowId={(row) => row.id}
                className="rounded-none border-0"
                emptyState={<EmptyState title="No inventory batches" description="Received stock batches will appear here." />}
              />
            </CardContent>
          </Card>
        </>
      )}

      <Modal
        open={edit !== null}
        onClose={saving ? () => {} : () => setEdit(null)}
        title="Adjust Available Stock"
        description={edit?.label}
        size="sm"
        closeOnBackdropClick={!saving}
      >
        <form id="adjust-stock-form" className="space-y-4" onSubmit={(event) => void saveStock(event)}>
          <div className="space-y-1.5">
            <Label htmlFor="adjust-qty-input">Absolute available stock</Label>
            <Input
              id="adjust-qty-input"
              type="number"
              min="0"
              step="1"
              required
              className="min-h-[44px] font-mono tabular-nums"
              value={edit?.value ?? ''}
              onChange={(event) => setEdit((prev) => (prev ? { ...prev, value: event.target.value } : prev))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" className="min-h-[44px]" disabled={saving} onClick={() => setEdit(null)}>
              Cancel
            </Button>
            <Button type="submit" className="min-h-[44px]" loading={saving}>
              Save stock
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
