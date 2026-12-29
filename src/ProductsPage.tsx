import { useEffect, useState, type FormEvent } from 'react';
import { createAutomationApi, createMarketplaceApi, type MarketplaceListing, type MarketplaceListingRequest } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, Input, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const marketplace = createMarketplaceApi(api);
const automationApi = createAutomationApi();
type Draft = { title: string; description: string; price: string; priceUnit: string; category: string; condition: string; warranty: string; transactionMode: string; visibility: string; location: string; imageUrls: string };
const blankDraft = (): Draft => ({ title: '', description: '', price: '', priceUnit: '', category: '', condition: 'GOOD', warranty: '', transactionMode: 'CHAT_ONLY', visibility: 'COMMUNITY', location: '', imageUrls: '' });
const columns: DataTableColumn<MarketplaceListing>[] = [
  { key: 'title', header: 'Product', cell: (item) => <span className="font-medium">{item.title}</span> },
  { key: 'category', header: 'Category', cell: (item) => item.category || '—' },
  { key: 'price', header: 'Price', cell: (item) => `${new Intl.NumberFormat(undefined, { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(item.price)}${item.priceUnit ? ` / ${item.priceUnit}` : ''}` },
  { key: 'stock', header: 'Available', cell: (item) => item.availableQuantity ?? '—' },
  { key: 'status', header: 'Status', cell: (item) => <Badge variant={item.status === 'ACTIVE' ? 'success' : item.status === 'SOLD' ? 'warning' : 'default'}>{item.status.replaceAll('_', ' ')}</Badge> },
  { key: 'updated', header: 'Updated', cell: (item) => { const date = new Date(item.updatedAt); return Number.isNaN(date.getTime()) ? item.updatedAt : date.toLocaleDateString(); } },
];

export default function ProductsPage({ canManage = false, canDelete = false }: { canManage?: boolean; canDelete?: boolean }) {
  const [products, setProducts] = useState<MarketplaceListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyListingId, setBusyListingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [aiNote, setAiNote] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  useEffect(() => {
    let active = true;
    marketplace.getMyListings().then((items) => { if (active) { setProducts(items); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load your products.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  function beginEdit(product?: MarketplaceListing) {
    setEditingId(product?.id ?? null);
    setDraft(product ? { title: product.title, description: product.description || '', price: String(product.price), priceUnit: product.priceUnit || '', category: product.category, condition: product.condition || 'GOOD', warranty: product.warranty || '', transactionMode: product.transactionMode || 'CHAT_ONLY', visibility: product.visibility || 'COMMUNITY', location: product.location || '', imageUrls: product.imageUrls.join('\n') } : blankDraft());
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (!draft) return;
    const price = Number(draft.price);
    const request: MarketplaceListingRequest = { title: draft.title.trim(), description: draft.description.trim(), price, priceUnit: draft.priceUnit.trim() || undefined, category: draft.category.trim(), condition: draft.condition as MarketplaceListingRequest['condition'], warranty: draft.warranty.trim() || undefined, transactionMode: draft.transactionMode as MarketplaceListingRequest['transactionMode'], visibility: draft.visibility as MarketplaceListingRequest['visibility'], location: draft.location.trim() || undefined, imageUrls: draft.imageUrls.split(/\r?\n/).map((url) => url.trim()).filter(Boolean) };
    if (!request.title || request.title.length > 150 || !request.category || !Number.isFinite(price) || price < 0 || request.description && request.description.length > 2000 || request.imageUrls && request.imageUrls.length > 10) { setError('Enter a title (up to 150 characters), category, non-negative price, description up to 2,000 characters, and no more than 10 image URLs.'); return; }
    setSaving(true); setError('');
    try { const item = editingId == null ? await marketplace.createListing(request) : await marketplace.updateListing(editingId, request); setProducts((current) => editingId == null ? [item, ...current] : current.map((product) => product.id === item.id ? item : product)); setDraft(null); setEditingId(null); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save this product.'); }
    finally { setSaving(false); }
  }
  async function toggleListing(item: MarketplaceListing) {
    const status = item.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setBusyListingId(item.id); setError('');
    try { await marketplace.updateListingStatus(item.id, status); setProducts((current) => current.map((product) => product.id === item.id ? { ...product, status } : product)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update listing availability.'); }
    finally { setBusyListingId(null); }
  }
  async function deleteListing(item: MarketplaceListing) {
    if (!window.confirm(`Delete listing “${item.title}”? It will be hidden from the marketplace.`)) return;
    setBusyListingId(item.id); setError('');
    try { await marketplace.deleteListing(item.id); setProducts((current) => current.filter((product) => product.id !== item.id)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not delete this listing.'); }
    finally { setBusyListingId(null); }
  }
  const textField = (label: string, key: keyof Draft, required = false, type = 'text') => <label className="block space-y-1 text-sm font-medium">{label}<Input type={type} required={required} value={draft?.[key] ?? ''} onChange={(event) => setDraft((current) => current ? { ...current, [key]: event.target.value } : current)} /></label>;
  const tableColumns: DataTableColumn<MarketplaceListing>[] = canManage || canDelete ? [...columns, { key: 'action', header: 'Actions', cell: (item) => <div className="flex flex-wrap gap-2">{canManage ? <Button size="sm" variant="outline" onClick={() => beginEdit(item)}>Edit</Button> : null}{canManage && (item.status === 'ACTIVE' || item.status === 'PAUSED') ? <Button size="sm" variant="outline" disabled={busyListingId === item.id} onClick={() => void toggleListing(item)}>{busyListingId === item.id ? 'Saving…' : item.status === 'ACTIVE' ? 'Pause' : 'Resume'}</Button> : null}{canDelete && item.status !== 'DELETED' ? <Button size="sm" variant="danger" disabled={busyListingId === item.id} onClick={() => void deleteListing(item)}>{busyListingId === item.id ? 'Saving…' : 'Delete'}</Button> : null}</div> }] : columns;
  return <div className="space-y-5"><PageHeader title="Products" description={`${products.length} listings owned by your signed-in account.`} />{error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
    {canManage && !draft ? <Button onClick={() => beginEdit()}>Add product</Button> : null}
    {draft ? <Card><CardContent className="space-y-4 p-5"><h2 className="font-semibold">{editingId == null ? 'Add product' : 'Edit product'}</h2><form className="grid gap-4 sm:grid-cols-2" onSubmit={(event) => void save(event)}>
      {textField('Title', 'title', true)}{textField('Category', 'category', true)}{textField('Price', 'price', true, 'number')}{textField('Price unit', 'priceUnit')}
      <label className="block space-y-1 text-sm font-medium">Condition<select className="w-full rounded-md border border-slate-300 bg-white px-3 py-2" value={draft.condition} onChange={(event) => setDraft({ ...draft, condition: event.target.value })}>{['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'].map((value) => <option key={value}>{value}</option>)}</select></label>
      <label className="block space-y-1 text-sm font-medium">Transaction mode<select className="w-full rounded-md border border-slate-300 bg-white px-3 py-2" value={draft.transactionMode} onChange={(event) => setDraft({ ...draft, transactionMode: event.target.value })}>{['CHAT_ONLY', 'CHAT_CALL', 'IN_APP_PAYMENT', 'BARTER', 'FREE'].map((value) => <option key={value}>{value.replaceAll('_', ' ')}</option>)}</select></label>
      <label className="block space-y-1 text-sm font-medium">Visibility<select className="w-full rounded-md border border-slate-300 bg-white px-3 py-2" value={draft.visibility} onChange={(event) => setDraft({ ...draft, visibility: event.target.value })}>{['COMMUNITY', 'NEARBY'].map((value) => <option key={value}>{value}</option>)}</select></label>
      {textField('Warranty', 'warranty')}{textField('Location', 'location')}
      <label className="block space-y-1 text-sm font-medium sm:col-span-2">Description<textarea className="min-h-24 w-full rounded-md border border-slate-300 bg-white px-3 py-2" maxLength={2000} value={draft.description} onChange={(event) => setDraft({ ...draft, description: event.target.value })} /></label>
      <label className="block space-y-1 text-sm font-medium sm:col-span-2">Image URLs, one per line<textarea className="min-h-20 w-full rounded-md border border-slate-300 bg-white px-3 py-2" value={draft.imageUrls} onChange={(event) => setDraft({ ...draft, imageUrls: event.target.value })} /></label>
      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="button" variant="outline" disabled={aiBusy || !draft.title.trim()} onClick={() => void (async () => {
          setAiBusy(true);
          try {
            const p = Number(draft.price) || 0;
            const res = await automationApi.triggerWorkflow<object, { summary: string; suggestedPrice: number }>(
              'marketplace-listing-screener-and-price-optimizer',
              { title: draft.title.trim(), category: draft.category.trim(), price: p },
            );
            setAiNote(res.status === 'success' ? `${res.data.summary} Recommended price: ₹${res.data.suggestedPrice}.` : 'The AI listing screener is not available right now, so this listing has not been screened.');
          } finally { setAiBusy(false); }
        })()}>{aiBusy ? 'Screening…' : 'AI Listing Screener'}</Button>
        <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save product'}</Button>
        <Button type="button" variant="outline" onClick={() => { setDraft(null); setEditingId(null); setAiNote(''); }}>Cancel</Button>
      </div>
      {aiNote ? <p className="sm:col-span-2 rounded-lg border border-indigo-200 bg-indigo-50 p-2.5 text-xs text-indigo-900">{aiNote}</p> : null}
    </form></CardContent></Card> : null}
    <Card><CardContent className="p-0">{loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading your products" /></div> : <DataTable caption="Your marketplace products" columns={tableColumns} rows={products} getRowId={(item) => item.id} emptyState={<EmptyState title="No products yet" description="Listings created by your account will appear here." />} />}</CardContent></Card>
  </div>;
}
