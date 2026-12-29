import { useCallback, useEffect, useState } from 'react';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type { AdTechCampaignSummary, FoodMealPlanSummary, JewelleryVendorSummary, VoucherSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';

const eco = createEcosystemApi(api);

export default function VendorVerticalsPage() {
  const [plans, setPlans] = useState<FoodMealPlanSummary[]>([]);
  const [campaigns, setCampaigns] = useState<AdTechCampaignSummary[]>([]);
  const [vouchers, setVouchers] = useState<VoucherSummary[]>([]);
  const [jewellers, setJewellers] = useState<JewelleryVendorSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const loads = trackLoads();
      const [p, c, v, j] = await Promise.all([
        loads.load('meal plans', eco.getFoodMealPlans(), []),
        loads.load('campaigns', eco.getAdCampaigns(), []),
        loads.load('vouchers', eco.getVouchers(), []),
        loads.load('jewellers', eco.getNearbyJewelleryVendors(), []),
      ]);
      setPlans(Array.isArray(p) ? p : []);
      setCampaigns(Array.isArray(c) ? c : []);
      setVouchers(Array.isArray(v) ? v : []);
      setJewellers(Array.isArray(j) ? j : []);
      setProblems(loads.problems());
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
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void load()} />}
      {loading ? <Spinner label="Loading vendor verticals" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">Fresh Kitchen Meal Plans ({countOf(problems, plans.length, 'meal plans')})</h2>
            {plans.map((p, idx) => {
              const row = p as unknown as Record<string, unknown>;
              const title = String(row.name ?? row.title ?? 'Meal Plan');
              const price = row.pricePerMeal ?? row.price ?? 0;
              return <div key={String(row.id ?? idx)} className="flex justify-between rounded border p-2.5 text-sm"><span>{title}</span><Badge>₹{String(price)}</Badge></div>;
            })}
          </CardContent></Card>
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">AdTech & Vouchers ({countOf(problems, campaigns.length + vouchers.length, 'campaigns', 'vouchers')})</h2>
            {campaigns.map((c, idx) => {
              const row = c as unknown as Record<string, unknown>;
              const key = String(row.campaignId ?? row.id ?? `campaign-${idx}`);
              const label = String(row.name ?? row.title ?? row.brandName ?? 'Campaign');
              const status = String(row.status ?? 'ACTIVE');
              return <div key={key} className="flex justify-between rounded border p-2.5 text-sm"><span>{label}</span><Badge>{status}</Badge></div>;
            })}
            {vouchers.map((v, idx) => {
              const row = v as unknown as Record<string, unknown>;
              const key = String(row.id ?? row.campaignId ?? `voucher-${idx}`);
              const title = String(row.productName ?? row.title ?? row.campaignName ?? 'Voucher');
              const suffix = row.code ?? row.brandName;
              const badge = row.discountValue != null ? `₹${String(row.discountValue)}` : String(row.status ?? 'ACTIVE');
              return <div key={key} className="flex justify-between rounded border p-2.5 text-sm"><span>{suffix ? `${title} (${String(suffix)})` : title}</span><Badge variant="success">{badge}</Badge></div>;
            })}
            {jewellers.map((j, idx) => {
              const row = j as unknown as Record<string, unknown>;
              const label = String(row.shopName ?? row.businessName ?? 'Jeweller');
              return <div key={String(row.id ?? `jeweller-${idx}`)} className="flex justify-between rounded border p-2.5 text-sm"><span>{label}</span><Badge>Jewellery</Badge></div>;
            })}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
