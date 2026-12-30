import { useEffect, useState } from 'react';
import {
  createMarketplaceApi,
  createVendorCommerceApi,
  type StoredUser,
  type VendorStoreProfile,
} from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, NavIcon, PageHeader, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const marketplace = createMarketplaceApi(api);
const commerce = createVendorCommerceApi(api);

type OverviewMetrics = {
  loading: boolean;
  store: VendorStoreProfile | null;
  ordersCount: number | null;
  listingsCount: number | null;
  activeListingsCount: number | null;
  availableUnits: number | null;
  outOfStockCount: number | null;
  customersCount: number | null;
  settlementsCount: number | null;
};

const INITIAL_METRICS: OverviewMetrics = {
  loading: true,
  store: null,
  ordersCount: null,
  listingsCount: null,
  activeListingsCount: null,
  availableUnits: null,
  outOfStockCount: null,
  customersCount: null,
  settlementsCount: null,
};

export interface OverviewPageProps {
  user: StoredUser;
  caps: {
    canViewOrders: boolean;
    canViewSettlements: boolean;
    canViewCustomers: boolean;
    canCreateListing: boolean;
    canManageInventory: boolean;
  };
  onNavigate: (href: string) => void;
}

export default function OverviewPage({ user, caps, onNavigate }: OverviewPageProps) {
  const [metrics, setMetrics] = useState<OverviewMetrics>(INITIAL_METRICS);

  useEffect(() => {
    let active = true;
    setMetrics(INITIAL_METRICS);

    Promise.allSettled([
      marketplace.getMyStoreProfile(),
      caps.canViewOrders ? marketplace.getMySales(0, 1) : Promise.reject(new Error('not-permitted')),
      marketplace.getMyListings(),
      commerce.getStats(),
      caps.canViewCustomers ? commerce.getCustomers(0, 1) : Promise.reject(new Error('not-permitted')),
      caps.canViewSettlements ? marketplace.getMySettlements(0, 1) : Promise.reject(new Error('not-permitted')),
    ]).then(([storeRes, salesRes, listingsRes, statsRes, customersRes, settlementsRes]) => {
      if (!active) return;
      const listings = listingsRes.status === 'fulfilled' ? listingsRes.value : null;
      setMetrics({
        loading: false,
        store: storeRes.status === 'fulfilled' ? storeRes.value : null,
        ordersCount: salesRes.status === 'fulfilled' ? salesRes.value.totalElements : null,
        listingsCount: listings ? listings.length : null,
        activeListingsCount: listings ? listings.filter((item) => item.status === 'ACTIVE').length : null,
        availableUnits: statsRes.status === 'fulfilled' ? statsRes.value.totalInventoryUnits : null,
        outOfStockCount: statsRes.status === 'fulfilled' ? statsRes.value.outOfStockProducts : null,
        customersCount: customersRes.status === 'fulfilled' ? customersRes.value.totalElements : null,
        settlementsCount: settlementsRes.status === 'fulfilled' ? settlementsRes.value.totalElements : null,
      });
    });

    return () => {
      active = false;
    };
  }, [caps.canViewCustomers, caps.canViewOrders, caps.canViewSettlements]);

  const displayName = user.fullName || user.email || String(user.userId);
  const storeName = metrics.store?.businessName || metrics.store?.sellerName;

  const coreModules = [
    {
      id: 'orders',
      title: 'Seller Orders',
      href: '/orders',
      value: metrics.loading ? '…' : !caps.canViewOrders ? 'Restricted' : metrics.ordersCount != null ? metrics.ordersCount.toLocaleString('en-IN') : 'Available',
      detail: caps.canViewOrders
        ? 'Confirm, process, ship, and verify buyer handover PINs.'
        : 'Requires community selection and View Marketplace permission.',
      cta: 'Manage orders',
      disabled: !caps.canViewOrders,
    },
    {
      id: 'products',
      title: 'Product Listings',
      href: '/products',
      value: metrics.loading ? '…' : metrics.listingsCount != null ? metrics.listingsCount.toLocaleString('en-IN') : 'Available',
      detail:
        metrics.listingsCount != null && metrics.activeListingsCount != null
          ? `${metrics.activeListingsCount.toLocaleString('en-IN')} active listings · AI Listing Screener ready.`
          : 'Create, edit, pause/resume listings and run AI Listing Screener.',
      cta: 'Manage products',
      disabled: false,
    },
    {
      id: 'inventory',
      title: 'Inventory & Batches',
      href: '/inventory',
      value: metrics.loading ? '…' : metrics.availableUnits != null ? metrics.availableUnits.toLocaleString('en-IN') : 'Available',
      detail:
        metrics.outOfStockCount != null
          ? `${metrics.outOfStockCount.toLocaleString('en-IN')} out-of-stock variants · Track reserved & batch stock.`
          : 'Track variant stock levels, reserved counts, and expiry batches.',
      cta: 'Review stock & batches',
      disabled: false,
    },
    {
      id: 'store',
      title: 'Store Profile & Readiness',
      href: '/store',
      value: metrics.loading
        ? '…'
        : metrics.store?.rating != null
          ? `${metrics.store.rating.toFixed(1)} / 5`
          : metrics.store
            ? (metrics.store.isOpen ? 'Open' : 'Closed')
            : 'Available',
      detail: metrics.store
        ? `${(metrics.store.totalOrdersCompleted ?? 0).toLocaleString('en-IN')} completed orders · ${(metrics.store.totalReviews ?? 0).toLocaleString('en-IN')} reviews.`
        : 'View store KYC status, rating, and open/close availability.',
      cta: 'View store status',
      disabled: false,
    },
    {
      id: 'customers',
      title: 'Customer Summary',
      href: '/customers',
      value: metrics.loading ? '…' : !caps.canViewCustomers ? 'Restricted' : metrics.customersCount != null ? metrics.customersCount.toLocaleString('en-IN') : 'Available',
      detail: caps.canViewCustomers
        ? 'Read-only buyer order counts and recency (contact details omitted).'
        : 'Requires View Commerce Orders permission.',
      cta: 'View customer summary',
      disabled: !caps.canViewCustomers,
    },
    {
      id: 'settlements',
      title: 'Settlements Ledger',
      href: '/settlements',
      value: metrics.loading ? '…' : !caps.canViewSettlements ? 'Restricted' : metrics.settlementsCount != null ? `${metrics.settlementsCount.toLocaleString('en-IN')} records` : 'Read-only',
      detail: caps.canViewSettlements
        ? 'Read-only settlement records and net payouts. Payout actions remain unavailable.'
        : 'Requires View Commerce Settlements permission.',
      cta: 'Inspect settlements',
      disabled: !caps.canViewSettlements,
    },
  ];

  const specializedShortcuts = [
    { id: 'pickup-scanner', label: 'Pickup Verify & Bulk', href: '/pickup-scanner' },
    { id: 'gst-khata', label: 'GST, Khata & Group-Buy', href: '/gst-khata' },
    { id: 'procurement', label: 'Society Procurement', href: '/procurement' },
    { id: 'fresh', label: 'Mana Fresh Ops', href: '/fresh' },
    { id: 'promotions', label: 'Promotions & Disputes', href: '/promotions' },
    { id: 'verticals', label: 'Verticals & AdTech', href: '/verticals' },
    { id: 'analytics', label: 'Analytics Hub', href: '/analytics' },
    { id: 'workforce', label: 'Workforce & Staff', href: '/workforce' },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Mana Vendor Portal"
        description={
          storeName
            ? `Day-to-day seller operations console for ${storeName}.`
            : 'Day-to-day seller operations console for your Mana vendor account.'
        }
        actions={
          <>
            {caps.canCreateListing ? (
              <Button variant="outline" className="min-h-[44px]" onClick={() => onNavigate('/products')}>
                Manage products
              </Button>
            ) : null}
            {caps.canViewOrders ? (
              <Button className="min-h-[44px]" onClick={() => onNavigate('/orders')}>
                View orders
              </Button>
            ) : null}
          </>
        }
      />

      {/* Welcome & Verified Access Banner */}
      <Card>
        <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="success">Verified Seller Access</Badge>
              <span className="inline-flex items-center rounded-full bg-[#EEF2FF] px-2.5 py-0.5 font-mono text-xs font-medium text-[#312E81]">
                {user.vendorId ? `Vendor #${user.vendorId}` : 'Backend session context'}
              </span>
              {metrics.store ? (
                <Badge variant={metrics.store.isOpen ? 'success' : 'warning'}>
                  {metrics.store.isOpen ? 'Store Open' : 'Store Closed'}
                </Badge>
              ) : null}
            </div>
            <h2 className="font-heading text-lg font-semibold text-[var(--foreground)]">
              Welcome back, {displayName}
            </h2>
            <p className="text-sm text-[var(--muted-foreground)]">
              Workspace: <strong className="font-semibold text-[var(--foreground)]">{storeName || 'Vendor'}</strong>
              {metrics.store?.kycStatus ? ` · KYC: ${metrics.store.kycStatus}` : ''}
              {' · '}Seller order, product, inventory, customer-summary, store-profile, and settlement read workflows are active.
            </p>
          </div>
          <Button variant="secondary" className="min-h-[44px] shrink-0" onClick={() => onNavigate('/store')}>
            Store readiness
          </Button>
        </CardContent>
      </Card>

      {/* Account & Context Summary */}
      <section aria-label="Account summary" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Account" value={displayName} />
        <StatCard label="Workspace" value="Vendor" helper={user.role || 'Seller'} />
        <StatCard
          label="Vendor context"
          value={<span className="font-mono tabular-nums">{user.vendorId ? `#${user.vendorId}` : 'Session'}</span>}
          helper={user.communityId ? `Community #${user.communityId}` : 'Community pending'}
        />
        <StatCard label="Access" value="Verified" helper="Payout actions disabled" />
      </section>

      {/* Core Seller Modules Grid */}
      <section aria-label="Core seller workflows" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {coreModules.map((mod) => (
          <Card key={mod.id} className="flex flex-col justify-between">
            <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
                      {mod.title}
                    </p>
                    <p className="mt-1.5 font-heading text-2xl font-bold text-[var(--foreground)] tabular-nums">
                      {mod.value}
                    </p>
                  </div>
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[var(--mana-accent-soft)] text-[var(--primary)]">
                    <NavIcon itemId={mod.id} />
                  </div>
                </div>
                <p className="text-sm text-[var(--muted-foreground)]">{mod.detail}</p>
              </div>
              <div className="pt-1">
                <Button
                  variant="outline"
                  size="sm"
                  className="min-h-[44px] w-full justify-between"
                  disabled={mod.disabled}
                  onClick={() => onNavigate(mod.href)}
                >
                  <span>{mod.cta}</span>
                  <span aria-hidden="true">→</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </section>

      {/* Specialized Seller Operations */}
      <Card>
        <CardContent className="space-y-4 p-5 sm:p-6">
          <div>
            <h2 className="font-heading text-base font-semibold text-[var(--foreground)]">
              Specialized Seller Operations
            </h2>
            <p className="text-sm text-[var(--muted-foreground)]">
              Direct shortcuts to fulfillment, GST/Khata billing, procurement, Mana Fresh, verticals, analytics, and staff.
            </p>
          </div>
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {specializedShortcuts.map((shortcut) => (
              <button
                key={shortcut.id}
                type="button"
                onClick={() => onNavigate(shortcut.href)}
                className="flex min-h-[44px] items-center gap-2.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3.5 py-2.5 text-left text-sm font-medium text-[var(--foreground)] transition-colors hover:border-[var(--primary)] hover:bg-[var(--mana-accent-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
              >
                <span className="flex h-5 w-5 shrink-0 items-center justify-center text-[var(--primary)]" aria-hidden="true">
                  <NavIcon itemId={shortcut.id} />
                </span>
                <span className="truncate">{shortcut.label}</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
