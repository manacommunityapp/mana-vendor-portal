import { useEffect, useState, type FormEvent } from 'react';
import { getPortalAccessRule } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAuthApi, ManaApiError, type StoredUser } from '@manacommunityapp/api-sdk';
import { AppShell, Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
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
import { api } from './lib/api';
import './index.css';

const portalName = 'Mana Vendor Portal';
const auth = createAuthApi(api);
const vendorRule = getPortalAccessRule('vendor');
const navGroups = [{ id: 'store', title: 'Seller workspace', items: [
  { id: 'overview', label: 'Overview', href: '/' },
  { id: 'store', label: 'Store', href: '/store' },
  { id: 'products', label: 'Products', href: '/products' },
  { id: 'inventory', label: 'Inventory', href: '/inventory' },
  { id: 'orders', label: 'Orders', href: '/orders' },
  { id: 'customers', label: 'Customers', href: '/customers' },
  { id: 'settlements', label: 'Settlements', href: '/settlements' },
  { id: 'gst-khata', label: 'GST, Khata & Group-Buy', href: '/gst-khata' },
  { id: 'procurement', label: 'Society Procurement', href: '/procurement' },
  { id: 'fresh', label: 'Mana Fresh Ops', href: '/fresh' },
  { id: 'verticals', label: 'Verticals & AdTech', href: '/verticals' },
  { id: 'workforce', label: 'Workforce & Staff', href: '/workforce' },
] }];

type Session = { status: 'loading' } | { status: 'signed-out' } | { status: 'ready'; user: StoredUser } | { status: 'error'; message: string };
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }

function VendorWorkspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  const [activeItemId, setActiveItemId] = useState(window.location.pathname === '/orders' ? 'orders' : window.location.pathname === '/products' ? 'products' : window.location.pathname === '/store' ? 'store' : window.location.pathname === '/inventory' ? 'inventory' : window.location.pathname === '/settlements' ? 'settlements' : window.location.pathname === '/gst-khata' ? 'gst-khata' : window.location.pathname === '/customers' ? 'customers' : window.location.pathname === '/procurement' ? 'procurement' : window.location.pathname === '/fresh' ? 'fresh' : window.location.pathname === '/verticals' ? 'verticals' : window.location.pathname === '/workforce' ? 'workforce' : 'overview');
  useEffect(() => { const sync = () => setActiveItemId(window.location.pathname === '/orders' ? 'orders' : window.location.pathname === '/products' ? 'products' : window.location.pathname === '/store' ? 'store' : window.location.pathname === '/inventory' ? 'inventory' : window.location.pathname === '/settlements' ? 'settlements' : window.location.pathname === '/gst-khata' ? 'gst-khata' : window.location.pathname === '/customers' ? 'customers' : window.location.pathname === '/procurement' ? 'procurement' : window.location.pathname === '/fresh' ? 'fresh' : window.location.pathname === '/verticals' ? 'verticals' : window.location.pathname === '/workforce' ? 'workforce' : 'overview'); window.addEventListener('popstate', sync); if (!['/', '/orders', '/products', '/store', '/inventory', '/settlements', '/gst-khata', '/customers', '/procurement', '/fresh', '/verticals', '/workforce'].includes(window.location.pathname)) window.history.replaceState(null, '', '/'); return () => window.removeEventListener('popstate', sync); }, []);
  const canViewOrders = Boolean(user.communityId) && user.permissions?.includes('View Marketplace') === true;
  function navigate(item: { id: string; href?: string }) { if (!item.href) return; window.history.pushState(null, '', item.href); setActiveItemId(item.id); }
  return (
    <PortalAccessProvider
      portal="vendor"
      subject={user}
      rule={vendorRule}
      fallback={<main className="grid min-h-screen place-items-center"><Spinner label="Verifying vendor workspace access" /></main>}
      denied={(decision) => <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Vendor workspace unavailable" description={decision.message} /><Button variant="outline" onClick={onLogout} disabled={busy}>Sign out</Button></CardContent></Card></main>}
    >
      <AppShell
        brand={<span className="font-bold text-emerald-700">Mana</span>}
        portalName={portalName}
        activeItemId={activeItemId}
        navGroups={navGroups.map((group) => ({ ...group, items: group.items.map((item) => item.id === 'orders' ? { ...item, disabled: !canViewOrders } : item.id === 'settlements' ? { ...item, disabled: user.permissions?.includes('View Commerce Settlements') !== true } : item.id === 'customers' ? { ...item, disabled: user.permissions?.includes('View Commerce Orders') !== true } : item) }))}
        onNavigate={navigate}
        headerActions={<div className="flex items-center gap-3"><Badge variant="success">{user.vendorId ? `Vendor #${user.vendorId}` : 'Vendor access verified'}</Badge><Button variant="outline" size="sm" onClick={onLogout} disabled={busy}>Sign out</Button></div>}
      >
        {activeItemId === 'orders' ? canViewOrders ? <OrdersPage /> : <PageHeader title="Orders unavailable" description="Select a community and obtain View Marketplace permission to access seller orders." /> : activeItemId === 'products' ? <ProductsPage canManage={user.permissions?.includes('Create Listing') === true} canDelete={user.permissions?.includes('Delete Listing') === true} /> : activeItemId === 'store' ? <StorePage canManage={user.permissions?.includes('Create Listing') === true} /> : activeItemId === 'inventory' ? <InventoryPage canManage={user.permissions?.includes('Manage Commerce Inventory') === true} /> : activeItemId === 'settlements' ? <SettlementsPage /> : activeItemId === 'gst-khata' ? <VendorFinanceGstPage /> : activeItemId === 'customers' ? <CustomersPage /> : activeItemId === 'procurement' ? <ProcurementPage /> : activeItemId === 'fresh' ? <VendorFreshPage vendorIdProp={user.vendorId ? Number(user.vendorId) : null} /> : activeItemId === 'verticals' ? <VendorVerticalsPage /> : activeItemId === 'workforce' ? <WorkforcePage /> : <>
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
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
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
    setSession({ status: 'signed-out' }); setBusy(false);
  }
  if (session.status === 'loading') return <main className="grid min-h-screen place-items-center"><Spinner label="Checking your Mana session" /></main>;
  if (session.status === 'error') return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Could not verify your session" description={session.message} /><Button onClick={() => window.location.reload()}>Try again</Button></CardContent></Card></main>;
  if (session.status === 'signed-out') return <main className="mx-auto grid min-h-screen max-w-md place-items-center p-6"><Card className="w-full"><CardContent className="space-y-5 p-6">
    <PageHeader title="Sign in to Mana" description="Use your Mana account to open the vendor workspace." />
    <form className="space-y-4" onSubmit={handleLogin}>
      <label className="block space-y-1.5 text-sm font-medium">Email or mobile number<Input autoComplete="username" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} /></label>
      <label className="block space-y-1.5 text-sm font-medium">Password<Input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
    </form>
  </CardContent></Card></main>;
  return <VendorWorkspace user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
}
