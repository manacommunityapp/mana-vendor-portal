import { useEffect, useState } from 'react';
import { createMarketplaceApi, type VendorStoreProfile } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const marketplace = createMarketplaceApi(api);

export default function StorePage({ canManage = false }: { canManage?: boolean }) {
  const [store, setStore] = useState<VendorStoreProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    setStore(null);
    marketplace
      .getMyStoreProfile()
      .then((profile) => {
        if (active) {
          setStore(profile);
          setError('');
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load your store profile.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [version]);

  async function toggleOpen() {
    if (!store || loading || saving || !canManage) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const updated = await marketplace.setMyStoreOpen(!store.isOpen);
      setStore(updated);
      setNotice(updated.isOpen ? 'Store is now open for new community orders.' : 'Store has been closed temporarily.');
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not update store visibility.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Store"
        description="Store identity, marketplace readiness, KYC verification, and open/close availability."
        actions={
          <Button
            variant="outline"
            className="min-h-[44px]"
            disabled={loading || saving}
            onClick={() => setVersion((current) => current + 1)}
          >
            {error ? 'Retry' : 'Refresh'}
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
            <Spinner label="Loading seller profile" />
          </CardContent>
        </Card>
      ) : store ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              label="Store / Business Name"
              value={store.businessName || store.sellerName}
              helper={store.businessName && store.sellerName && store.businessName !== store.sellerName ? store.sellerName : undefined}
            />
            <StatCard
              label="Completed Orders"
              value={<span className="tabular-nums">{(store.totalOrdersCompleted ?? 0).toLocaleString('en-IN')}</span>}
            />
            <StatCard
              label="Store Rating"
              value={<span className="tabular-nums">{store.rating == null ? 'No rating' : `${store.rating.toFixed(1)} / 5.0`}</span>}
            />
            <StatCard
              label="Review Count"
              value={<span className="tabular-nums">{(store.totalReviews ?? 0).toLocaleString('en-IN')}</span>}
              helper="Verified community reviews"
            />
          </div>

          <div className="grid gap-6 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader className="flex-col justify-between gap-4 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center">
                <div className="space-y-1">
                  <CardTitle className="text-lg">Seller Status &amp; Readiness</CardTitle>
                  <p className="text-sm text-[var(--muted-foreground)]">
                    Controls whether buyers in Mana marketplace can place new orders.
                  </p>
                </div>
                {canManage ? (
                  <Button
                    variant={store.isOpen ? 'danger' : 'primary'}
                    className="min-h-[44px] shrink-0"
                    disabled={saving || !store.isActive}
                    loading={saving}
                    onClick={() => void toggleOpen()}
                  >
                    {store.isOpen ? 'Close store temporarily' : 'Open store'}
                  </Button>
                ) : null}
              </CardHeader>

              <CardContent className="space-y-5 pt-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Badge variant={store.isActive ? 'success' : 'warning'}>
                    {store.isActive ? 'Active Seller' : 'Inactive Seller'}
                  </Badge>
                  <Badge variant={store.isOpen ? 'success' : 'warning'}>
                    {store.isOpen ? 'Store Open' : 'Store Closed'}
                  </Badge>
                  <Badge variant={store.kycStatus === 'VERIFIED' ? 'info' : 'warning'}>
                    KYC: {store.kycStatus || 'Pending'}
                  </Badge>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/60 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Seller Type</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--foreground)]">{store.sellerType || '—'}</p>
                  </div>
                  <div className="rounded-lg border border-[var(--border)] bg-[var(--muted)]/60 p-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Seller Account</p>
                    <p className="mt-1 text-sm font-semibold text-[var(--foreground)]">{store.sellerName || '—'}</p>
                  </div>
                </div>

                <div className="space-y-1.5 border-t border-[var(--border)] pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">Store Description</p>
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-[var(--foreground)]">
                    {store.storeDescription || 'No store description yet.'}
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Access &amp; Controls</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-3.5 text-xs leading-relaxed text-indigo-950">
                  {canManage
                    ? 'You have permission to open or close store availability. Closing the store pauses incoming buyer orders without deleting listings.'
                    : 'Open/close store controls require Create Listing permission from a Mana marketplace administrator.'}
                </div>
                {!store.isActive ? (
                  <NotificationBanner variant="warning">
                    This seller profile is currently inactive. Store visibility cannot be opened until activated by support.
                  </NotificationBanner>
                ) : null}
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}
    </div>
  );
}
