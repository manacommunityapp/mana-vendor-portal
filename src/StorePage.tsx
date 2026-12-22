import { useEffect, useState } from 'react';
import { createMarketplaceApi, type VendorStoreProfile } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const marketplace = createMarketplaceApi(api);
export default function StorePage({ canManage = false }: { canManage?: boolean }) {
  const [store, setStore] = useState<VendorStoreProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [version, setVersion] = useState(0);
  useEffect(() => {
    let active = true; setLoading(true); setError(''); setStore(null);
    marketplace.getMyStoreProfile().then((profile) => { if (active) { setStore(profile); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load your store profile.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [version]);
  async function toggleOpen() {
    if (!store || loading || saving || !canManage) return;
    setSaving(true); setError('');
    try { setStore(await marketplace.setMyStoreOpen(!store.isOpen)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not update store visibility.'); }
    finally { setSaving(false); }
  }
  return <div className="space-y-5"><PageHeader title="Store" description="Your seller profile and marketplace readiness." actions={<Button variant="outline" disabled={loading || saving} onClick={() => setVersion((current) => current + 1)}>{error ? 'Retry' : 'Refresh'}</Button>} />{error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}{loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading seller profile" /></div> : store ? <><div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"><StatCard label="Store" value={store.businessName || store.sellerName} /><StatCard label="Completed orders" value={(store.totalOrdersCompleted ?? 0).toLocaleString()} /><StatCard label="Rating" value={store.rating == null ? 'No rating' : `${store.rating.toFixed(1)} / 5`} /><StatCard label="Reviews" value={(store.totalReviews ?? 0).toLocaleString()} /></div><Card><CardContent className="space-y-4 p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-semibold">Seller status</h2><p className="text-sm text-slate-600">Store visibility is controlled by the current backend profile.</p></div><div className="flex flex-wrap gap-2"><Badge variant={store.isActive ? 'success' : 'warning'}>{store.isActive ? 'Active' : 'Inactive'}</Badge><Badge variant={store.isOpen ? 'success' : 'default'}>{store.isOpen ? 'Open' : 'Closed'}</Badge><Badge variant={store.kycStatus === 'VERIFIED' ? 'success' : 'warning'}>KYC: {store.kycStatus || 'Unknown'}</Badge>{canManage ? <Button size="sm" variant="outline" disabled={saving || !store.isActive} onClick={() => void toggleOpen()}>{saving ? 'Saving…' : store.isOpen ? 'Close store' : 'Open store'}</Button> : null}</div></div><dl className="grid gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2"><div><dt className="text-xs font-semibold uppercase text-slate-500">Seller type</dt><dd className="mt-1 text-sm">{store.sellerType || '—'}</dd></div><div><dt className="text-xs font-semibold uppercase text-slate-500">Description</dt><dd className="mt-1 whitespace-pre-wrap text-sm">{store.storeDescription || 'No store description yet.'}</dd></div></dl></CardContent></Card></> : null}</div>;
}
