# Mana Vendor Portal

Store, Customers and Settlements provide Refresh/Retry controls. Customer and
settlement loading failures do not display empty-result tables or stale records;
successful pages retain their server pagination. TypeScript and production
builds passed, and local signed-in browser checks verified retry and failure
states. The local backend currently lacks customer-summary and seller-settlement
routes, and the seeded account has no seller profile, so successful populated
lists and store actions still need the updated backend and a vendor fixture.

Independent React + TypeScript portal for the Mana ecosystem.

## Available workflows

- Cookie-backed Mana sign-in, session restoration, sign-out, and vendor access gate.
- Seller orders at `/orders`: paginated community-scoped sales, valid fulfillment transitions, and buyer-PIN handover confirmation.
- Marketplace listings at `/products`; create/edit and pause/resume require `Create Listing`, deletion requires `Delete Listing`, and backend mutations verify owner plus selected community.
- Commerce inventory at `/inventory`, including seller-owned batches and stock summaries; absolute available quantity edits require `Manage Commerce Inventory`.
- Seller profile and open/closed control at `/store`, gated by `Create Listing` and active profile status.
- Customer summaries at `/customers`, requiring `View Commerce Orders`; no customer contact fields are returned.
- Marketplace settlements at `/settlements`, read-only and scoped to seller plus selected community; no payout request is offered.

The backend remains authoritative for user, seller, community, permission, and order transition checks. Marketplace listing quantity and vendor commerce inventory are separate stock systems. Payout mutations remain disabled.

## Local development

From the frontend workspace root after installing pnpm dependencies:

```sh
pnpm --filter '@manacommunityapp/vendor-portal' dev
```

- Seller orders require View Marketplace and a selected community. The order queue follows the server payment-state transition policy, confirms cancellation, exposes a refresh control and directs paid online cancellation to support.
