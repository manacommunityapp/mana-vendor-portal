import { useCallback, useEffect, useState } from 'react';
import { createEcosystemApi } from '@manacommunityapp/api-sdk';
import type { AdTechCampaignSummary, FoodMealPlanSummary, JewelleryVendorSummary, VoucherSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { formatInr, humanizeEnum, statusBadgeVariant } from './lib/format';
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

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Merchant Verticals & AdTech"
        description="Fresh Kitchen meal plans, Jewellery storefront listings, sponsored campaigns, and vouchers."
        actions={
          <Button variant="outline" className="min-h-[44px]" onClick={() => void load()} disabled={loading}>
            Refresh
          </Button>
        }
      />

      {!loading ? <LoadProblemsBanner problems={problems} onRetry={() => void load()} /> : null}

      {loading ? (
        <Card>
          <CardContent className="grid min-h-48 place-items-center p-6">
            <Spinner label="Loading vendor verticals" />
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="text-lg">Fresh Kitchen Meal Plans</CardTitle>
                <Badge variant="primary" className="tabular-nums">
                  {countOf(problems, plans.length, 'meal plans')} plans
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                {plans.length === 0 ? (
                  <EmptyState title="No meal plans active" description="Fresh Kitchen meal subscriptions will appear here." />
                ) : (
                  plans.map((p, idx) => {
                    const row = p as unknown as Record<string, unknown>;
                    const title = String(row.name ?? row.title ?? 'Meal Plan');
                    const price = Number(row.pricePerMeal ?? row.price ?? 0);
                    return (
                      <div
                        key={String(row.id ?? idx)}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3.5 text-sm"
                      >
                        <span className="font-semibold text-[var(--foreground)]">{title}</span>
                        <Badge variant="success" className="font-mono tabular-nums">
                          {formatInr(price)} / meal
                        </Badge>
                      </div>
                    );
                  })
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex-row items-center justify-between">
                <CardTitle className="text-lg">AdTech &amp; Vouchers</CardTitle>
                <Badge variant="info" className="tabular-nums">
                  {countOf(problems, campaigns.length + vouchers.length, 'campaigns', 'vouchers')} items
                </Badge>
              </CardHeader>
              <CardContent className="space-y-3">
                {campaigns.length === 0 && vouchers.length === 0 ? (
                  <EmptyState title="No campaigns or vouchers" description="Sponsored campaigns and store vouchers appear here." />
                ) : (
                  <>
                    {campaigns.map((c, idx) => {
                      const row = c as unknown as Record<string, unknown>;
                      const key = String(row.campaignId ?? row.id ?? `campaign-${idx}`);
                      const label = String(row.name ?? row.title ?? row.brandName ?? 'Campaign');
                      const status = String(row.status ?? 'ACTIVE');
                      return (
                        <div key={key} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3.5 text-sm">
                          <span className="font-semibold text-[var(--foreground)]">{label}</span>
                          <Badge variant={statusBadgeVariant(status)}>{humanizeEnum(status)}</Badge>
                        </div>
                      );
                    })}
                    {vouchers.map((v, idx) => {
                      const row = v as unknown as Record<string, unknown>;
                      const key = String(row.id ?? row.campaignId ?? `voucher-${idx}`);
                      const title = String(row.productName ?? row.title ?? row.campaignName ?? 'Voucher');
                      const suffix = row.code ?? row.brandName;
                      const badge =
                        row.discountValue != null ? formatInr(Number(row.discountValue)) : humanizeEnum(String(row.status ?? 'ACTIVE'));
                      return (
                        <div key={key} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-3.5 text-sm">
                          <div>
                            <span className="font-semibold text-[var(--foreground)]">{title}</span>
                            {suffix ? <span className="ml-2 font-mono text-xs text-[var(--muted-foreground)]">({String(suffix)})</span> : null}
                          </div>
                          <Badge variant="success" className="font-mono tabular-nums">
                            {badge}
                          </Badge>
                        </div>
                      );
                    })}
                  </>
                )}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <div>
                <CardTitle className="text-lg">Nearby Jewellery Vendors</CardTitle>
                <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">
                  Community jewellery storefront partners in the marketplace.
                </p>
              </div>
              <Badge variant="warning" className="tabular-nums">
                {countOf(problems, jewellers.length, 'jewellers')}
              </Badge>
            </CardHeader>
            <CardContent>
              {jewellers.length === 0 ? (
                <EmptyState title="No nearby jewellery vendors" description="Community jewellery storefront partners will appear here." />
              ) : (
                <div className="grid gap-3 md:grid-cols-3">
                  {jewellers.map((j, idx) => {
                    const row = j as unknown as Record<string, unknown>;
                    const label = String(row.shopName ?? row.businessName ?? 'Jeweller');
                    return (
                      <div
                        key={String(row.id ?? `jeweller-${idx}`)}
                        className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border)] p-4 text-sm"
                      >
                        <span className="font-semibold text-[var(--foreground)]">{label}</span>
                        <Badge variant="warning">Jewellery</Badge>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
