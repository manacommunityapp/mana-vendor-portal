import { useEffect, useState, type FormEvent } from 'react';
import { createAutomationApi, createMarketplaceApi, createNodApi, NOD_PORTAL_PROFILES, type MarketplaceListing, type MarketplaceListingRequest } from '@manacommunityapp/api-sdk';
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
  NodControlPanel,
  NotificationBanner,
  PageHeader,
  Select,
  Spinner,
  Textarea,
  type DataTableColumn,
} from '@manacommunityapp/ui-kit';
import { ConfirmDialog } from './components/ConfirmDialog';
import { api } from './lib/api';
import { formatDate, formatInr, humanizeEnum, statusBadgeVariant } from './lib/format';

const marketplace = createMarketplaceApi(api);
const nodApi = createNodApi({ portal: 'vendor' });
const nodProfile = NOD_PORTAL_PROFILES.vendor;
const automationApi = createAutomationApi();

type Draft = {
  title: string;
  description: string;
  price: string;
  priceUnit: string;
  category: string;
  condition: string;
  warranty: string;
  transactionMode: string;
  visibility: string;
  location: string;
  imageUrls: string;
};

const blankDraft = (): Draft => ({
  title: '',
  description: '',
  price: '',
  priceUnit: '',
  category: '',
  condition: 'GOOD',
  warranty: '',
  transactionMode: 'CHAT_ONLY',
  visibility: 'COMMUNITY',
  location: '',
  imageUrls: '',
});

const baseColumns: DataTableColumn<MarketplaceListing>[] = [
  {
    key: 'title',
    header: 'Product Title',
    cell: (item) => <span className="font-semibold text-[var(--foreground)]">{item.title}</span>,
  },
  {
    key: 'category',
    header: 'Category',
    cell: (item) => <span className="text-[var(--muted-foreground)]">{item.category || '—'}</span>,
  },
  {
    key: 'price',
    header: 'Price / Unit',
    align: 'right',
    cell: (item) => (
      <span className="font-mono text-xs font-medium tabular-nums">
        {formatInr(item.price)}
        {item.priceUnit ? ` / ${item.priceUnit}` : ''}
      </span>
    ),
  },
  {
    key: 'stock',
    header: 'Available Qty',
    align: 'right',
    cell: (item) => <span className="font-mono text-xs tabular-nums">{item.availableQuantity ?? '—'}</span>,
  },
  {
    key: 'status',
    header: 'Status',
    cell: (item) => <Badge variant={statusBadgeVariant(item.status)}>{humanizeEnum(item.status)}</Badge>,
  },
  {
    key: 'updated',
    header: 'Updated',
    cell: (item) => <span className="text-xs text-[var(--muted-foreground)] tabular-nums">{formatDate(item.updatedAt)}</span>,
  },
];

export default function ProductsPage({ canManage = false, canDelete = false }: { canManage?: boolean; canDelete?: boolean }) {
  const [products, setProducts] = useState<MarketplaceListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [busyListingId, setBusyListingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [aiNote, setAiNote] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<MarketplaceListing | null>(null);

  useEffect(() => {
    let active = true;
    marketplace
      .getMyListings()
      .then((items) => {
        if (active) {
          setProducts(items);
          setError('');
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load your products.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function beginEdit(product?: MarketplaceListing) {
    setError('');
    setNotice('');
    setAiNote('');
    setEditingId(product?.id ?? null);
    setDraft(
      product
        ? {
            title: product.title,
            description: product.description || '',
            price: String(product.price),
            priceUnit: product.priceUnit || '',
            category: product.category,
            condition: product.condition || 'GOOD',
            warranty: product.warranty || '',
            transactionMode: product.transactionMode || 'CHAT_ONLY',
            visibility: product.visibility || 'COMMUNITY',
            location: product.location || '',
            imageUrls: product.imageUrls.join('\n'),
          }
        : blankDraft(),
    );
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const price = Number(draft.price);
    const request: MarketplaceListingRequest = {
      title: draft.title.trim(),
      description: draft.description.trim(),
      price,
      priceUnit: draft.priceUnit.trim() || undefined,
      category: draft.category.trim(),
      condition: draft.condition as MarketplaceListingRequest['condition'],
      warranty: draft.warranty.trim() || undefined,
      transactionMode: draft.transactionMode as MarketplaceListingRequest['transactionMode'],
      visibility: draft.visibility as MarketplaceListingRequest['visibility'],
      location: draft.location.trim() || undefined,
      imageUrls: draft.imageUrls
        .split(/\r?\n/)
        .map((url) => url.trim())
        .filter(Boolean),
    };
    if (
      !request.title ||
      request.title.length > 150 ||
      !request.category ||
      !Number.isFinite(price) ||
      price < 0 ||
      (request.description && request.description.length > 2000) ||
      (request.imageUrls && request.imageUrls.length > 10)
    ) {
      setError('Enter a title (up to 150 characters), category, non-negative price, description up to 2,000 characters, and no more than 10 image URLs.');
      return;
    }
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const item =
        editingId == null
          ? await marketplace.createListing(request)
          : await marketplace.updateListing(editingId, request);
      setProducts((current) =>
        editingId == null ? [item, ...current] : current.map((product) => (product.id === item.id ? item : product)),
      );
      setNotice(editingId == null ? `Created product “${item.title}”.` : `Updated product “${item.title}”.`);
      setDraft(null);
      setEditingId(null);
      setAiNote('');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not save this product.');
    } finally {
      setSaving(false);
    }
  }

  async function toggleListing(item: MarketplaceListing) {
    const status = item.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    setBusyListingId(item.id);
    setError('');
    setNotice('');
    try {
      await marketplace.updateListingStatus(item.id, status);
      setProducts((current) => current.map((product) => (product.id === item.id ? { ...product, status } : product)));
      setNotice(`“${item.title}” is now ${status.toLowerCase()}.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update listing availability.');
    } finally {
      setBusyListingId(null);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const item = deleteTarget;
    setBusyListingId(item.id);
    setError('');
    setNotice('');
    try {
      await marketplace.deleteListing(item.id);
      setProducts((current) => current.filter((product) => product.id !== item.id));
      setNotice(`Deleted product “${item.title}”.`);
      setDeleteTarget(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not delete this listing.');
    } finally {
      setBusyListingId(null);
    }
  }

  async function runAiScreener() {
    if (!draft || !draft.title.trim()) return;
    setAiBusy(true);
    try {
      const p = Number(draft.price) || 0;
      const res = await automationApi.triggerWorkflow<object, { summary: string; suggestedPrice: number }>(
        'marketplace-listing-screener-and-price-optimizer',
        { title: draft.title.trim(), category: draft.category.trim(), price: p },
      );
      setAiNote(
        res.status === 'success'
          ? `${res.data.summary} Recommended price: ${formatInr(res.data.suggestedPrice)}.`
          : 'The AI listing screener is not available right now, so this listing has not been screened.',
      );
    } finally {
      setAiBusy(false);
    }
  }

  const tableColumns: DataTableColumn<MarketplaceListing>[] =
    canManage || canDelete
      ? [
          ...baseColumns,
          {
            key: 'action',
            header: 'Actions',
            align: 'right',
            cell: (item) => (
              <div className="inline-flex flex-wrap justify-end gap-1.5">
                {canManage ? (
                  <Button size="sm" variant="outline" onClick={() => beginEdit(item)}>
                    Edit
                  </Button>
                ) : null}
                {canManage && (item.status === 'ACTIVE' || item.status === 'PAUSED') ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busyListingId === item.id}
                    onClick={() => void toggleListing(item)}
                  >
                    {busyListingId === item.id ? 'Saving…' : item.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                  </Button>
                ) : null}
                {canDelete && item.status !== 'DELETED' ? (
                  <Button
                    size="sm"
                    variant="danger"
                    disabled={busyListingId === item.id}
                    onClick={() => setDeleteTarget(item)}
                  >
                    {busyListingId === item.id ? 'Saving…' : 'Delete'}
                  </Button>
                ) : null}
              </div>
            ),
          },
        ]
      : baseColumns;

  return (
    <div className="space-y-6">
      <PageHeader
        title={
          <span className="inline-flex flex-wrap items-center gap-3">
            <span>Products</span>
            <span className="rounded-full border border-[var(--border)] bg-[var(--muted)] px-2.5 py-0.5 font-mono text-xs font-medium text-[var(--foreground)] tabular-nums">
              {products.length} listings
            </span>
          </span>
        }
        description="Manage marketplace listings, INR pricing, visibility, and AI Listing Screener checks."
        actions={
          canManage && !draft ? (
            <Button className="min-h-[44px]" onClick={() => beginEdit()}>
              Add product
            </Button>
          ) : null
        }
      />

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? (
        <NotificationBanner variant="success" onDismiss={() => setNotice('')}>
          {notice}
        </NotificationBanner>
      ) : null}

      {draft ? (
        <Card>
          <CardHeader className="flex-col justify-between gap-3 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center">
            <div>
              <CardTitle className="text-lg">
                {editingId == null ? 'Create Product Listing' : 'Edit Product Listing'}
              </CardTitle>
              <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
                Run the AI Listing Screener before publishing to verify title clarity and pricing.
              </p>
            </div>
            <Button
              type="button"
              variant="secondary"
              className="min-h-[44px] shrink-0"
              disabled={aiBusy || !draft.title.trim()}
              loading={aiBusy}
              onClick={() => void runAiScreener()}
            >
              Run AI Listing Screener
            </Button>
          </CardHeader>

          <CardContent className="space-y-5 pt-5">
            {aiNote ? (
              <NotificationBanner variant="info" title="AI Listing Screener">
                {aiNote}
              </NotificationBanner>
            ) : null}

            <form className="grid gap-4 md:grid-cols-2 lg:grid-cols-3" onSubmit={(event) => void save(event)}>
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="prod-title">Product title *</Label>
                <Input
                  id="prod-title"
                  className="min-h-[44px]"
                  required
                  maxLength={150}
                  value={draft.title}
                  onChange={(event) => setDraft((current) => (current ? { ...current, title: event.target.value } : current))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-category">Category *</Label>
                <Input
                  id="prod-category"
                  className="min-h-[44px]"
                  required
                  value={draft.category}
                  onChange={(event) => setDraft((current) => (current ? { ...current, category: event.target.value } : current))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-price">Price (₹ INR) *</Label>
                <Input
                  id="prod-price"
                  type="number"
                  min="0"
                  step="0.01"
                  required
                  className="min-h-[44px] font-mono tabular-nums"
                  value={draft.price}
                  onChange={(event) => setDraft((current) => (current ? { ...current, price: event.target.value } : current))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-unit">Price unit</Label>
                <Input
                  id="prod-unit"
                  className="min-h-[44px]"
                  placeholder="e.g. 500 ml bottle, 1 kg"
                  value={draft.priceUnit}
                  onChange={(event) => setDraft((current) => (current ? { ...current, priceUnit: event.target.value } : current))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-condition">Condition</Label>
                <Select
                  id="prod-condition"
                  className="min-h-[44px]"
                  value={draft.condition}
                  onChange={(event) => setDraft({ ...draft, condition: event.target.value })}
                >
                  {['NEW', 'LIKE_NEW', 'GOOD', 'FAIR'].map((value) => (
                    <option key={value} value={value}>
                      {humanizeEnum(value)}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-mode">Transaction mode</Label>
                <Select
                  id="prod-mode"
                  className="min-h-[44px]"
                  value={draft.transactionMode}
                  onChange={(event) => setDraft({ ...draft, transactionMode: event.target.value })}
                >
                  {['CHAT_ONLY', 'CHAT_CALL', 'IN_APP_PAYMENT', 'BARTER', 'FREE'].map((value) => (
                    <option key={value} value={value}>
                      {humanizeEnum(value)}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-visibility">Visibility</Label>
                <Select
                  id="prod-visibility"
                  className="min-h-[44px]"
                  value={draft.visibility}
                  onChange={(event) => setDraft({ ...draft, visibility: event.target.value })}
                >
                  {['COMMUNITY', 'NEARBY'].map((value) => (
                    <option key={value} value={value}>
                      {humanizeEnum(value)}
                    </option>
                  ))}
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-warranty">Warranty / Shelf life</Label>
                <Input
                  id="prod-warranty"
                  className="min-h-[44px]"
                  value={draft.warranty}
                  onChange={(event) => setDraft((current) => (current ? { ...current, warranty: event.target.value } : current))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-location">Location</Label>
                <Input
                  id="prod-location"
                  className="min-h-[44px]"
                  value={draft.location}
                  onChange={(event) => setDraft((current) => (current ? { ...current, location: event.target.value } : current))}
                />
              </div>

              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="prod-desc">Description</Label>
                <Textarea
                  id="prod-desc"
                  rows={3}
                  maxLength={2000}
                  value={draft.description}
                  onChange={(event) => setDraft((current) => (current ? { ...current, description: event.target.value } : current))}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="prod-images">Image URLs (one per line)</Label>
                <Textarea
                  id="prod-images"
                  rows={3}
                  className="font-mono text-xs"
                  value={draft.imageUrls}
                  onChange={(event) => setDraft((current) => (current ? { ...current, imageUrls: event.target.value } : current))}
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border)] pt-4 md:col-span-2 lg:col-span-3">
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-[44px]"
                  onClick={() => {
                    setDraft(null);
                    setEditingId(null);
                    setAiNote('');
                  }}
                >
                  Cancel
                </Button>
                <Button type="submit" className="min-h-[44px]" loading={saving}>
                  Save listing
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <CardHeader className="flex-row items-center justify-between border-b border-[var(--border)] pb-4">
          <CardTitle className="text-lg">Marketplace Catalog</CardTitle>
          <span className="text-xs text-[var(--muted-foreground)] tabular-nums">
            Showing {products.length} {products.length === 1 ? 'listing' : 'listings'}
          </span>
        </CardHeader>

        <CardContent className="p-0">
          {loading ? (
            <div className="grid min-h-40 place-items-center">
              <Spinner label="Loading your products" />
            </div>
          ) : products.length === 0 ? (
            <div className="p-6">
              <EmptyState title="No products yet" description="Listings created by your account will appear here." />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  caption="Your marketplace products"
                  columns={tableColumns}
                  rows={products}
                  getRowId={(item) => item.id}
                  className="rounded-none border-0"
                />
              </div>

              {/* Mobile Stacked Cards */}
              <div className="divide-y divide-[var(--border)] md:hidden">
                {products.map((item) => (
                  <article key={item.id} className="space-y-3 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="font-semibold text-[var(--foreground)]">{item.title}</h3>
                        <p className="text-xs text-[var(--muted-foreground)]">
                          {item.category || 'Uncategorized'} · Updated {formatDate(item.updatedAt)}
                        </p>
                      </div>
                      <Badge variant={statusBadgeVariant(item.status)}>{humanizeEnum(item.status)}</Badge>
                    </div>
                    <div className="flex items-center justify-between border-t border-[var(--border)] pt-2 text-sm">
                      <span className="font-mono font-semibold tabular-nums">
                        {formatInr(item.price)}
                        {item.priceUnit ? ` / ${item.priceUnit}` : ''}
                      </span>
                      <span className="font-mono text-xs text-[var(--muted-foreground)] tabular-nums">
                        Qty: {item.availableQuantity ?? '—'}
                      </span>
                    </div>
                    {canManage || canDelete ? (
                      <div className="grid grid-cols-3 gap-2">
                        {canManage ? (
                          <Button size="sm" variant="outline" className="min-h-[44px]" onClick={() => beginEdit(item)}>
                            Edit
                          </Button>
                        ) : null}
                        {canManage && (item.status === 'ACTIVE' || item.status === 'PAUSED') ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="min-h-[44px]"
                            disabled={busyListingId === item.id}
                            onClick={() => void toggleListing(item)}
                          >
                            {busyListingId === item.id ? 'Saving…' : item.status === 'ACTIVE' ? 'Pause' : 'Resume'}
                          </Button>
                        ) : null}
                        {canDelete && item.status !== 'DELETED' ? (
                          <Button
                            size="sm"
                            variant="danger"
                            className="min-h-[44px]"
                            disabled={busyListingId === item.id}
                            onClick={() => setDeleteTarget(item)}
                          >
                            Delete
                          </Button>
                        ) : null}
                      </div>
                    ) : null}
                  </article>
                ))}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={deleteTarget !== null}
        title={deleteTarget ? `Delete “${deleteTarget.title}”?` : 'Delete product listing?'}
        description="This removes the listing from the Mana marketplace catalog. Active orders will not be affected."
        confirmLabel="Confirm delete"
        cancelLabel="Cancel"
        variant="danger"
        busy={busyListingId !== null}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />

      <NodControlPanel
        client={nodApi}
        appId={nodProfile.id}
        portalName={nodProfile.name}
        skillName={nodProfile.skill}
        defaultWorkflow={nodProfile.defaultWorkflows[0]}
        guardrails={nodProfile.guardrails}
      />
    </div>
  );
}
