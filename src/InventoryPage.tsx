import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { createVendorCommerceApi, type VendorCommerceProduct, type VendorCommerceStats, type VendorInventoryBatch } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, Input, PageHeader, Spinner, StatCard, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const commerce = createVendorCommerceApi(api);
type VariantRow = { id: string; product: string; name: string; sku: string; available: number; reserved: number; committed: number };
const initialStats: VendorCommerceStats = { totalProducts: 0, activeProducts: 0, outOfStockProducts: 0, draftProducts: 0, totalInventoryUnits: 0, reservedUnits: 0, committedUnits: 0 };
export default function InventoryPage({ canManage = false }: { canManage?: boolean }) {
  const [products, setProducts] = useState<VendorCommerceProduct[]>([]);
  const [batches, setBatches] = useState<VendorInventoryBatch[]>([]);
  const [stats, setStats] = useState(initialStats);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [edit, setEdit] = useState<{ id: string; value: string } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.all([commerce.getProducts(), commerce.getInventoryBatches(), commerce.getStats()])
      .then(([items, stock, summary]) => { if (active) { setProducts(items); setBatches(stock); setStats(summary); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load vendor inventory.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const rows = useMemo(() => products.flatMap((product) => (product.variants ?? []).map((variant) => ({ id: variant.id, product: product.name || product.productName || 'Product', name: variant.variantName || 'Default variant', sku: variant.sku || '—', available: variant.availableStock ?? 0, reserved: variant.reservedStock ?? 0, committed: variant.committedStock ?? 0 }))), [products]);
  async function saveStock(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!edit) return;
    const availableQty = Number(edit.value);
    if (!Number.isSafeInteger(availableQty) || availableQty < 0) { setError('Available quantity must be a non-negative whole number.'); return; }
    setSaving(true); setError('');
    try { await commerce.setVariantAvailableStock(edit.id, availableQty); setProducts((items) => items.map((product) => ({ ...product, variants: product.variants?.map((variant) => variant.id === edit.id ? { ...variant, availableStock: availableQty } : variant) }))); setStats((current) => ({ ...current, totalInventoryUnits: current.totalInventoryUnits + availableQty - rows.find((row) => row.id === edit.id)!.available })); setEdit(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update available stock.'); }
    finally { setSaving(false); }
  }
  const variantColumns: DataTableColumn<VariantRow>[] = [{ key: 'product', header: 'Product', cell: (row) => <span className="font-medium">{row.product}</span> }, { key: 'variant', header: 'Variant / SKU', cell: (row) => <>{row.name}<span className="block text-xs text-slate-500">{row.sku}</span></> }, { key: 'available', header: 'Available', cell: (row) => row.available }, { key: 'reserved', header: 'Reserved', cell: (row) => row.reserved }, { key: 'committed', header: 'Committed', cell: (row) => row.committed }, ...(canManage ? [{ key: 'action', header: 'Action', cell: (row: VariantRow) => <Button size="sm" variant="outline" onClick={() => setEdit({ id: row.id, value: String(row.available) })}>Adjust</Button> }] : [])];
  const batchColumns: DataTableColumn<VendorInventoryBatch>[] = [{ key: 'product', header: 'Product / variant', cell: (row) => <>{row.productName || '—'}<span className="block text-xs text-slate-500">{row.variantName || '—'}</span></> }, { key: 'batch', header: 'Batch', cell: (row) => row.batchNumber || row.id }, { key: 'remaining', header: 'Remaining', cell: (row) => row.remainingQuantity ?? '—' }, { key: 'expiry', header: 'Expiry', cell: (row) => row.expiryDate || '—' }, { key: 'status', header: 'Status', cell: (row) => <Badge variant={row.status === 'ACTIVE' ? 'success' : 'default'}>{row.status || '—'}</Badge> }];
  return <div className="space-y-5"><PageHeader title="Inventory" description="Stock and batch records for products owned by your signed-in vendor account." />{error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}{edit ? <Card><CardContent className="flex flex-wrap items-end gap-3 p-4"><form className="flex flex-wrap items-end gap-3" onSubmit={(event) => void saveStock(event)}><label className="space-y-1 text-sm font-medium">Available stock<Input type="number" min="0" step="1" required value={edit.value} onChange={(event) => setEdit({ ...edit, value: event.target.value })} /></label><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save quantity'}</Button><Button type="button" variant="outline" onClick={() => setEdit(null)}>Cancel</Button></form></CardContent></Card> : null}{loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading vendor inventory" /></div> : <><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="Products" value={stats.totalProducts.toLocaleString()} /><StatCard label="Active products" value={stats.activeProducts.toLocaleString()} /><StatCard label="Available units" value={stats.totalInventoryUnits.toLocaleString()} /><StatCard label="Out-of-stock variants" value={stats.outOfStockProducts.toLocaleString()} /></div><Card><CardContent className="p-0"><DataTable caption="Vendor inventory by variant" columns={variantColumns} rows={rows} getRowId={(row) => row.id} emptyState={<EmptyState title="No inventory variants" description="Commerce product variants will appear here." />} /></CardContent></Card><Card><CardContent className="p-0"><DataTable caption="Vendor stock batches" columns={batchColumns} rows={batches} getRowId={(row) => row.id} emptyState={<EmptyState title="No inventory batches" description="Received stock batches will appear here." />} /></CardContent></Card></>}</div>;
}
