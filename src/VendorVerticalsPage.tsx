import { useCallback, useEffect, useState } from 'react';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type { AdTechCampaignSummary, FoodMealPlanSummary, JewelleryVendorSummary, VoucherSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);

export default function VendorVerticalsPage() {
  const [plans, setPlans] = useState<FoodMealPlanSummary[]>([]);
  const [campaigns, setCampaigns] = useState<AdTechCampaignSummary[]>([]);
  const [vouchers, setVouchers] = useState<VoucherSummary[]>([]);
  const [jewellers, setJewellers] = useState<JewelleryVendorSummary[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, c, v, j] = await Promise.all([
        eco.getFoodMealPlans().catch(() => []),
        eco.getAdCampaigns().catch(() => []),
        eco.getVouchers().catch(() => []),
        eco.getNearbyJewelleryVendors().catch(() => []),
      ]);
      setPlans(Array.isArray(p) ? p : []);
      setCampaigns(Array.isArray(c) ? c : []);
      setVouchers(Array.isArray(v) ? v : []);
      setJewellers(Array.isArray(j) ? j : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Merchant Verticals & AdTech"
        description="Manage Fresh Kitchen meal plans, Jewellery storefront listings, and sponsored vouchers."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {loading ? <Spinner label="Loading vendor verticals" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">Fresh Kitchen Meal Plans ({plans.length})</h2>
            {plans.map((p) => <div key={p.id} className="flex justify-between rounded border p-2.5 text-sm"><span>{p.title}</span><Badge>₹{p.price}</Badge></div>)}
          </CardContent></Card>
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">AdTech & Vouchers ({campaigns.length + vouchers.length})</h2>
            {campaigns.map((c) => <div key={c.id} className="flex justify-between rounded border p-2.5 text-sm"><span>{c.title}</span><Badge>{c.status || 'ACTIVE'}</Badge></div>)}
            {vouchers.map((v) => <div key={v.id} className="flex justify-between rounded border p-2.5 text-sm"><span>{v.title} ({v.code})</span><Badge variant="success">₹{v.discountValue}</Badge></div>)}
            {jewellers.map((j) => <div key={j.id} className="flex justify-between rounded border p-2.5 text-sm"><span>{j.businessName}</span><Badge>Jewellery</Badge></div>)}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
