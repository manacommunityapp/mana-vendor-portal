import { useEffect, useRef, useState, type ReactNode } from 'react';
import { getPortalAccessRule } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAnalyticsHubApi, createAuthApi, createMyAccessApi, createNodApi, listPortalNodModules, ManaApiError, NOD_PORTAL_PROFILES, resolveNodModuleContext, type StoredUser } from '@manacommunityapp/api-sdk';
import { AppShell, AuthPanel, Badge, Button, Card, CardContent, MyAccessView, NodModuleDrawerButton, PageHeader, PortalAnalyticsHubView, Spinner, UserProfileMenu } from '@manacommunityapp/ui-kit';

const nodApi = createNodApi({ portal: 'vendor' });
const nodProfile = NOD_PORTAL_PROFILES.vendor;
const nodModules = [...listPortalNodModules('vendor')];
import OverviewPage from './OverviewPage';
import OrdersPage from './OrdersPage';
import ProductsPage from './ProductsPage';
import StorePage from './StorePage';
import InventoryPage from './InventoryPage';
import SettlementsPage from './SettlementsPage';
import CustomersPage from './CustomersPage';
import WorkforcePage from './WorkforcePage';
import ProcurementPage from './ProcurementPage';
import VendorVerticalsPage from './VendorVerticalsPage';
import VendorFreshPage from './VendorFreshPage';
import VendorFinanceGstPage from './VendorFinanceGstPage';
import VendorPromotionsDisputesPage from './VendorPromotionsDisputesPage';
import VendorFulfillmentOpsPage, { type FulfillmentOpsTab } from './VendorFulfillmentOpsPage';
import DispatchCenterPage from './DispatchCenterPage';
import VendorPosPage from './VendorPosPage';
import { api, onUnauthorized } from './lib/api';
import { getVendorCapabilities, resolveVendorItem } from './lib/access';
import './index.css';

const portalName = 'Mana Vendor Portal';
const auth = createAuthApi(api);
const myAccess = createMyAccessApi(api);
const analyticsApi = createAnalyticsHubApi(api);
const vendorRule = getPortalAccessRule('vendor');
const navGroups = [{ id: 'store', title: 'Seller workspace', items: [
  { id: 'overview', label: 'Overview', href: '/' },
  { id: 'pos', label: 'Quick POS', href: '/pos' },
  { id: 'store', label: 'Store', href: '/store' },
  { id: 'products', label: 'Products', href: '/products' },
  { id: 'inventory', label: 'Inventory', href: '/inventory' },
  { id: 'orders', label: 'Orders', href: '/orders' },
  { id: 'dispatch', label: 'Dispatch, Scan & Print', href: '/dispatch' },
  { id: 'customers', label: 'Customers', href: '/customers' },
  { id: 'settlements', label: 'Settlements', href: '/settlements' },
  { id: 'promotions', label: 'Coupons & Promotions', href: '/promotions' },
  { id: 'disputes', label: 'Disputes', href: '/disputes' },
  { id: 'pickup-scanner', label: 'Pickup Verify', href: '/pickup-scanner' },
  { id: 'bulk-orders', label: 'Bulk Orders', href: '/bulk-orders' },
  { id: 'commission-rules', label: 'Commission Rules', href: '/commission-rules' },
  { id: 'capacity', label: 'Production Capacity', href: '/capacity' },
  { id: 'gst-khata', label: 'GST, Khata & Group-Buy', href: '/gst-khata' },
  { id: 'procurement', label: 'Society Procurement', href: '/procurement' },
  { id: 'fresh', label: 'Mana Fresh Ops', href: '/fresh' },
  { id: 'verticals', label: 'Verticals & AdTech', href: '/verticals' },
  { id: 'analytics', label: 'Analytics Hub', href: '/analytics' },
  { id: 'workforce', label: 'Workforce & Staff', href: '/workforce' },
] }];

type Session = { status: 'loading' } | { status: 'signed-out' } | { status: 'ready'; user: StoredUser } | { status: 'error'; message: string };
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }

function AuthShell({ children }: { children: ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col justify-between bg-[var(--background)] p-4 sm:p-6 lg:p-8">
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-[#1E1B4B] via-[#312E81] to-[#4C1D95] font-heading text-lg font-bold text-white shadow-sm">
            M
          </div>
          <div className="flex flex-col">
            <span className="font-heading text-base font-semibold leading-tight text-[var(--foreground)]">Mana</span>
            <span className="text-xs font-medium text-[var(--muted-foreground)]">Vendor Portal</span>
          </div>
        </div>
        <span className="hidden rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-1 text-xs font-semibold text-[var(--primary)] sm:inline-flex">
          Seller Operations Console
        </span>
      </header>

      <main className="mx-auto my-8 w-full max-w-lg">{children}</main>

      <footer className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
        <span>Mana Community Marketplace · Seller Operations</span>
        <span className="font-mono">INR (₹) · IST</span>
      </footer>
    </div>
  );
}

function VendorWorkspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  const [pathname, setPathname] = useState(window.location.pathname);
  const activeItemId = resolveVendorItem(pathname);
  useEffect(() => { const sync = () => setPathname(window.location.pathname); window.addEventListener('popstate', sync); return () => window.removeEventListener('popstate', sync); }, []);
  const caps = getVendorCapabilities(user);
  const canViewOrders = caps.canViewOrders;
  const canManageOrders = user.permissions?.includes('Manage Commerce Orders') ?? false;
  const canManageDisputes = user.permissions?.includes('Manage Categories') ?? false;
  function navigate(item: { id?: string; href?: string }) { if (!item.href) return; window.history.pushState(null, '', item.href); setPathname(item.href); }
  return (
    <PortalAccessProvider
      portal="vendor"
      subject={user}
      rule={vendorRule}
      fallback={
        <AuthShell>
          <Card>
            <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
              <Spinner label="Verifying vendor workspace access" />
              <p className="text-sm text-[var(--muted-foreground)]">Checking your Mana account and seller workspace permissions…</p>
            </CardContent>
          </Card>
        </AuthShell>
      }
      denied={(decision) => (
        <AuthShell>
          <Card>
            <CardContent className="space-y-5 p-6 sm:p-8">
              <div className="flex items-start gap-3.5">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-700">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <circle cx="12" cy="12" r="10" />
                    <line x1="15" y1="9" x2="9" y2="15" />
                    <line x1="9" y1="9" x2="15" y2="15" />
                  </svg>
                </div>
                <PageHeader title="Vendor workspace unavailable" description={decision.message} />
              </div>
              {decision.reason === 'role_or_permission_required' ? <MyAccessView client={myAccess} /> : null}
              <Button variant="danger" className="min-h-[44px] w-full sm:w-auto" onClick={onLogout} disabled={busy}>
                Sign out &amp; switch account
              </Button>
            </CardContent>
          </Card>
        </AuthShell>
      )}
    >
      <AppShell
        brand={
          <span className="inline-flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--primary)] font-heading text-sm font-bold text-white shadow-xs">
              M
            </span>
            <span className="font-bold tracking-tight text-white">Mana</span>
          </span>
        }
        portalName={portalName}
        sidebarVariant="brand"
        activeItemId={activeItemId}
        navGroups={navGroups.map((group) => ({ ...group, items: group.items.map((item) => item.id === 'orders' ? { ...item, disabled: !canViewOrders } : item.id === 'settlements' ? { ...item, disabled: !caps.canViewSettlements } : item.id === 'customers' ? { ...item, disabled: !caps.canViewCustomers } : item) }))}
        onNavigate={navigate}
        headerActions={
          <div className="hidden items-center gap-2 rounded-full border border-[var(--border)] bg-[var(--muted)] px-3 py-1.5 sm:inline-flex">
            <span className="h-2 w-2 rounded-full bg-emerald-500" aria-hidden="true" />
            <span className="font-mono text-xs font-medium text-[var(--foreground)]">
              {user.vendorId ? `Vendor #${user.vendorId}` : 'Vendor access verified'}
            </span>
          </div>
        }
        userMenu={
          <UserProfileMenu
            name={user.fullName || user.email || String(user.userId)}
            email={user.email}
            roleLabel={user.role || 'Vendor'}
            contextLabel={user.vendorId ? `Vendor #${user.vendorId}` : 'Vendor access verified'}
            onLogout={onLogout}
            busy={busy}
          />
        }
      >
        {activeItemId === 'analytics' ? (
          <PortalAnalyticsHubView
            client={analyticsApi}
            pathname={pathname}
            onNavigate={(href) => navigate({ href })}
            title="Vendor & Store Analytics"
            description="Orders, fulfillment velocity, active listings, and commerce performance."
            filterModules={(list) => {
              const preferred = list.filter((m) => ['partner-workspace', 'marketplace', 'fresh-food', 'group-buying', 'vendors-offers', 'my-work'].includes(m.key));
              return preferred.length > 0 ? preferred : list;
            }}
            resolveLink={(link) => {
              if (!link) return null;
              const p = link.split(/[?#]/, 1)[0].replace(/\/+$/, '') || '/';
              if (p === '/orders' || p === '/marketplace/orders') return '/orders';
              if (p === '/products' || p === '/marketplace') return '/products';
              if (p === '/fresh' || p === '/food' || p === '/vendor-admin/fresh/dispatch') return '/fresh';
              if (p === '/group-buying' || p === '/group-buying/deals' || p === '/marketplace/group-orders') return '/gst-khata';
              if (p === '/deals' || p === '/group-buying/demand-board') return '/promotions';
              if (p === '/vendor/procurement' || p === '/community/procurement') return '/procurement';
              if (p === '/payments' || p === '/finance' || p === '/vendor-admin') return '/settlements';
              if (p === '/adtech') return '/verticals';
              if (p === '/workforce' || p === '/vendor-admin/work-orders') return '/workforce';
              return null;
            }}
          />
        ) : activeItemId === 'pos' ? <VendorPosPage /> : activeItemId === 'dispatch' ? <DispatchCenterPage vendorId={user.vendorId ? Number(user.vendorId) : null} /> : activeItemId === 'orders' ? canViewOrders ? <OrdersPage /> : <PageHeader title="Orders unavailable" description="Select a community and obtain View Marketplace permission to access seller orders." /> : activeItemId === 'products' ? <ProductsPage canManage={caps.canCreateListing} canDelete={caps.canDeleteListing} /> : activeItemId === 'store' ? <StorePage canManage={caps.canCreateListing} /> : activeItemId === 'inventory' ? <InventoryPage canManage={caps.canManageInventory} /> : activeItemId === 'settlements' ? <SettlementsPage /> : activeItemId === 'promotions' || activeItemId === 'flash-sales' || activeItemId === 'disputes' || activeItemId === 'loyalty' ? <VendorPromotionsDisputesPage initialTab={activeItemId === 'promotions' ? 'coupons' : activeItemId} canManageOrders={canManageOrders} canManageDisputes={canManageDisputes} /> : activeItemId === 'pickup-scanner' || activeItemId === 'bulk-orders' || activeItemId === 'commission-rules' || activeItemId === 'capacity' ? <VendorFulfillmentOpsPage vendorId={user.vendorId ? Number(user.vendorId) : null} canManageOrders={canManageOrders} initialTab={activeItemId as FulfillmentOpsTab} /> : activeItemId === 'gst-khata' ? <VendorFinanceGstPage /> : activeItemId === 'customers' ? <CustomersPage /> : activeItemId === 'procurement' ? <ProcurementPage /> : activeItemId === 'fresh' ? <VendorFreshPage vendorIdProp={user.vendorId ? Number(user.vendorId) : null} /> : activeItemId === 'verticals' ? <VendorVerticalsPage /> : activeItemId === 'workforce' ? <WorkforcePage /> : <OverviewPage user={user} caps={caps} onNavigate={(href) => navigate({ href })} />}
      </AppShell>
      <NodModuleDrawerButton
        variant="floating"
        client={nodApi}
        appId={nodProfile.id}
        portalName={nodProfile.name}
        skillName={nodProfile.skill}
        activeModule={resolveNodModuleContext('vendor', pathname)}
        modules={nodModules}
        reviewerName={user.fullName || user.email}
        guardrails={nodProfile.guardrails}
      />
    </PortalAccessProvider>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [sessionNotice, setSessionNotice] = useState('');
  const sessionStatusRef = useRef<Session['status']>('loading');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    sessionStatusRef.current = session.status;
  }, [session.status]);
  useEffect(() => {
    return onUnauthorized(() => {
      if (sessionStatusRef.current !== 'ready') return;
      sessionStatusRef.current = 'signed-out';
      setSessionNotice('Your session expired. Please sign in again.');
      setSession({ status: 'signed-out' });
    });
  }, []);
  useEffect(() => {
    let active = true;
    auth.getMe().then((user) => { if (active) setSession({ status: 'ready', user }); })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ManaApiError && cause.status === 401) setSession({ status: 'signed-out' });
        else setSession({ status: 'error', message: errorMessage(cause) });
      });
    return () => { active = false; };
  }, []);
  async function handleLogout() {
    setBusy(true);
    try { await auth.logout(); } catch { /* clear the local view if the server session expired */ }
    setSessionNotice('');
    setSession({ status: 'signed-out' }); setBusy(false);
  }
  if (session.status === 'loading') {
    return (
      <AuthShell>
        <Card>
          <CardContent className="flex flex-col items-center gap-4 p-8 text-center">
            <Spinner label="Restoring your vendor session" />
            <p className="text-sm text-[var(--muted-foreground)]">Verifying your Mana account and seller workspace permissions…</p>
            <div className="w-full space-y-2 pt-1">
              <div className="mx-auto h-2.5 w-3/4 animate-pulse rounded-full bg-[var(--muted)]" />
              <div className="mx-auto h-2.5 w-1/2 animate-pulse rounded-full bg-[var(--muted)]" />
            </div>
          </CardContent>
        </Card>
      </AuthShell>
    );
  }
  if (session.status === 'error') {
    return (
      <AuthShell>
        <Card>
          <CardContent className="space-y-5 p-6 sm:p-8">
            <div className="flex items-start gap-3.5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-800">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" />
                  <polyline points="12 6 12 12 16 14" />
                </svg>
              </div>
              <PageHeader title="Could not verify your session" description={session.message} />
            </div>
            <Button className="min-h-[44px] w-full sm:w-auto" onClick={() => window.location.reload()}>
              Retry verification
            </Button>
          </CardContent>
        </Card>
      </AuthShell>
    );
  }
  if (session.status === 'signed-out') {
    return (
      <AuthShell>
        <AuthPanel
          title="Sign in to Mana Vendor Portal"
          description="Use your Mana account credentials to manage your store, orders, inventory, and settlements."
          auth={auth}
          signUpNote="Standard Mana member accounts do not automatically include seller privileges. New accounts require vendor access to be granted by an administrator."
          notice={sessionNotice || undefined}
          onAuthenticated={async () => {
            setSessionNotice('');
            setSession({ status: 'ready', user: await auth.getMe() });
          }}
        />
      </AuthShell>
    );
  }
  return <VendorWorkspace user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
}
