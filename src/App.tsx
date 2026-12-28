import { useEffect, useRef, useState, type FormEvent } from 'react';
import { getPortalAccessRule } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAnalyticsHubApi, createAuthApi, createMyAccessApi, ManaApiError, type StoredUser } from '@manacommunityapp/api-sdk';
import { AppShell, AuthPanel, Badge, Button, Card, CardContent, MyAccessView, NotificationBanner, PageHeader, PortalAnalyticsHubView, Spinner, StatCard, UserProfileMenu } from '@manacommunityapp/ui-kit';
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
  { id: 'store', label: 'Store', href: '/store' },
  { id: 'products', label: 'Products', href: '/products' },
  { id: 'inventory', label: 'Inventory', href: '/inventory' },
  { id: 'orders', label: 'Orders', href: '/orders' },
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
      fallback={<main className="grid min-h-screen place-items-center"><Spinner label="Verifying vendor workspace access" /></main>}
      denied={(decision) => <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Vendor workspace unavailable" description={decision.message} />{decision.reason === 'role_or_permission_required' ? <MyAccessView client={myAccess} /> : null}<Button variant="outline" onClick={onLogout} disabled={busy}>Sign out</Button></CardContent></Card></main>}
    >
      <AppShell
        brand={<span className="font-bold tracking-tight text-white">Mana</span>}
        portalName={portalName}
        sidebarVariant="brand"
        activeItemId={activeItemId}
        navGroups={navGroups.map((group) => ({ ...group, items: group.items.map((item) => item.id === 'orders' ? { ...item, disabled: !canViewOrders } : item.id === 'settlements' ? { ...item, disabled: !caps.canViewSettlements } : item.id === 'customers' ? { ...item, disabled: !caps.canViewCustomers } : item) }))}
        onNavigate={navigate}
        headerActions={<Badge variant="success">{user.vendorId ? `Vendor #${user.vendorId}` : 'Vendor access verified'}</Badge>}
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
        {activeItemId === 'analytics' ? <PortalAnalyticsHubView client={analyticsApi} pathname={pathname} onNavigate={(href) => navigate({ href })} title="Vendor & Store Analytics" description="Orders, fulfillment velocity, active listings, and commerce performance." /> : activeItemId === 'orders' ? canViewOrders ? <OrdersPage /> : <PageHeader title="Orders unavailable" description="Select a community and obtain View Marketplace permission to access seller orders." /> : activeItemId === 'products' ? <ProductsPage canManage={caps.canCreateListing} canDelete={caps.canDeleteListing} /> : activeItemId === 'store' ? <StorePage canManage={caps.canCreateListing} /> : activeItemId === 'inventory' ? <InventoryPage canManage={caps.canManageInventory} /> : activeItemId === 'settlements' ? <SettlementsPage /> : activeItemId === 'promotions' || activeItemId === 'flash-sales' || activeItemId === 'disputes' || activeItemId === 'loyalty' ? <VendorPromotionsDisputesPage initialTab={activeItemId === 'promotions' ? 'coupons' : activeItemId} canManageOrders={canManageOrders} canManageDisputes={canManageDisputes} /> : activeItemId === 'pickup-scanner' || activeItemId === 'bulk-orders' || activeItemId === 'commission-rules' || activeItemId === 'capacity' ? <VendorFulfillmentOpsPage vendorId={user.vendorId ? Number(user.vendorId) : null} canManageOrders={canManageOrders} initialTab={activeItemId as FulfillmentOpsTab} /> : activeItemId === 'gst-khata' ? <VendorFinanceGstPage /> : activeItemId === 'customers' ? <CustomersPage /> : activeItemId === 'procurement' ? <ProcurementPage /> : activeItemId === 'fresh' ? <VendorFreshPage vendorIdProp={user.vendorId ? Number(user.vendorId) : null} /> : activeItemId === 'verticals' ? <VendorVerticalsPage /> : activeItemId === 'workforce' ? <WorkforcePage /> : <>
          <PageHeader title={portalName} description="Seller workspace for your Mana vendor account." />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Account" value={user.fullName || user.email || user.userId} />
            <StatCard label="Workspace" value="Vendor" />
            <StatCard label="Vendor context" value={user.vendorId ? `#${user.vendorId}` : "Provided by backend session"} />
            <StatCard label="Access" value="Verified" />
          </div>
          <Card className="mt-6"><CardContent className="space-y-2 p-6"><h2 className="font-semibold">Seller portal foundation</h2><p className="text-sm text-slate-600">Seller order, product, inventory, customer-summary, store-profile, and settlement read workflows are available. Payout actions remain disabled.</p></CardContent></Card>
        </>}
      </AppShell>
    </PortalAccessProvider>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [sessionNotice, setSessionNotice] = useState('');
  const sessionStatusRef = useRef<Session['status']>('loading');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try {
      await auth.login({ identifier: identifier.trim(), password });
      setPassword('');
      setSession({ status: 'ready', user: await auth.getMe() });
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }
  async function handleLogout() {
    setBusy(true);
    try { await auth.logout(); } catch { /* clear the local view if the server session expired */ }
    setSessionNotice('');
    setSession({ status: 'signed-out' }); setBusy(false);
  }
  if (session.status === 'loading') return <main className="grid min-h-screen place-items-center"><Spinner label="Checking your Mana session" /></main>;
  if (session.status === 'error') return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Could not verify your session" description={session.message} /><Button onClick={() => window.location.reload()}>Try again</Button></CardContent></Card></main>;
  if (session.status === 'signed-out') return (
    <AuthPanel
      description="Use your Mana account to open the vendor workspace."
      auth={auth}
      signUpNote="New accounts start as standard Mana members. After signing in, submit an access request or ask your administrator for vendor access."
      notice={sessionNotice || undefined}
      onAuthenticated={async () => {
        setSessionNotice('');
        setSession({ status: 'ready', user: await auth.getMe() });
      }}
    />
  );
  return <VendorWorkspace user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
}
