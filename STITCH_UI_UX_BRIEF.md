# Google Stitch Brief — Mana Vendor Portal

Paste the section below into Google Stitch. Use it to redesign the existing product UI, preserving its information architecture and real workflows.

---

## Product and audience

Design a responsive web application called **Mana Vendor Portal**. It is a day-to-day seller operations console for small businesses and vendors in the Mana community marketplace. Users sign in with a Mana account and manage store readiness, product listings, stock, orders, buyers, settlements, wholesale procurement, Fresh food operations, staff, promotions, finance, and marketplace verticals. The product serves busy operators who need to see status quickly, take safe actions, and understand what needs attention.

This is a desktop-first B2B dashboard that must also work well on tablet and mobile. Keep it practical, calm, trustworthy, and information-dense without looking cramped. Use clear labels and familiar commerce language. Amounts are in Indian rupees (₹), with dates and operational details readable at a glance.

## Brand and visual system

Use the existing Mana identity: deep indigo/violet brand surfaces, crisp white cards, pale cool blue-gray page background, and restrained semantic colors. The existing shared theme uses Plus Jakarta Sans / Inter, rounded 12px corners, and these approximate tokens:

- Page background: `#F0F4FF`; cards and inputs: `#FFFFFF`; elevated surface: `#E8EDF8`.
- Primary text: `#0D0D2B`; secondary text: `#5B6084`.
- Primary action: `#4F46E5`, hover `#4338CA`, pressed `#312E81`; soft accent tint: `rgba(79,70,229,.10)`.
- Sidebar: deep indigo-violet gradient (`#1E1B4B` through `#312E81` to `#4C1D95`), light text, subtle white separators.
- Semantic: success green `#10B981`; danger red `#DC2626`; info cyan `#06B6D4`; warning amber `#F59E0B`.
- Borders: thin cool indigo-tinted line, subtle rather than high contrast. Use soft, restrained shadows only for elevation.
- Typography: Plus Jakarta Sans or Inter; headings semibold/bold; body 14–16px; metadata 12–13px. Use tabular numerals for money and KPI values.

Create a consistent spacing scale (4/8/12/16/24/32px), 12px card radius, 8px control radius, visible focus rings, and minimum 44px touch targets. Keep colors and status meaning consistent across every module. Do not introduce a new brand palette or decorative gradients in content areas.

## Global application shell

Create a persistent app shell around all signed-in pages:

- **Desktop:** fixed/collapsible left sidebar, approximately 260px expanded; sticky top bar; centered content region with a sensible max width and 24–32px padding.
- Sidebar brand block: Mana mark/wordmark and “Vendor Portal”. Group navigation under “Seller workspace”. Include a sidebar search/filter because the menu is long. Show icons with labels, distinct active item treatment, hover state, disabled state, and clear grouping. Long labels wrap or truncate gracefully with tooltips.
- **Mobile:** compact top bar with menu button and portal name; sidebar becomes a slide-in drawer with scrim and close control. Keep the account menu reachable and avoid horizontal overflow.
- Top bar: current vendor context/status badge (e.g. “Vendor #…”) and user profile menu with name, email, role, and sign-out action.
- Content pages use a shared page header: title, one-line purpose description, and page actions aligned right. Keep heading scale and vertical rhythm consistent.
- Use shared cards, stat cards, badges, buttons, form controls, data tables, notification banners, empty states, and loading indicators.

### Main navigation (retain these destinations and labels)

1. Overview (`/`)
2. Store (`/store`)
3. Products (`/products`)
4. Inventory (`/inventory`)
5. Orders (`/orders`)
6. Customers (`/customers`)
7. Settlements (`/settlements`)
8. Coupons & Promotions (`/promotions`)
9. Disputes (`/disputes`)
10. Pickup Verify (`/pickup-scanner`)
11. Bulk Orders (`/bulk-orders`)
12. Commission Rules (`/commission-rules`)
13. Production Capacity (`/capacity`)
14. GST, Khata & Group-Buy (`/gst-khata`)
15. Society Procurement (`/procurement`)
16. Mana Fresh Ops (`/fresh`)
17. Verticals & AdTech (`/verticals`)
18. Analytics Hub (`/analytics`)
19. Workforce & Staff (`/workforce`)

Keep each route addressable. Some related destinations open a shared page with the relevant tab preselected: promotions/flash sales/disputes/loyalty share a module; pickup/bulk/commission/capacity share a fulfillment module.

## Screens and content to design

### 1. Sign in and access states

Use a branded, focused sign-in screen with Mana account authentication, identifier and password fields, clear primary sign-in action, inline error, loading/disabled feedback, and a short note that new accounts need vendor access granted by an administrator. Include session restoration/loading, session expired notice, retry if session verification fails, and an access-denied view with an explanation and sign-out. Do not imply that a standard member automatically has vendor privileges.

### 2. Overview

A concise landing dashboard titled “Mana Vendor Portal” with vendor account name, workspace, vendor context, and verified access summary cards. Add a welcome/overview area and direct links or shortcuts into core seller work. Existing data promises: seller order, product, inventory, customer-summary, store-profile, and settlement read workflows; payout actions are unavailable. Keep it honest and do not invent analytics values when the API does not provide them.

### 3. Store

Show store identity and marketplace readiness. Four KPI cards: store/business name, completed orders, rating, review count. A seller status card includes active/inactive, open/closed, and KYC status badges, plus a permission-gated open/close store control. Show seller type and store description. Include Refresh/Retry and loading/error states.

### 4. Products

Show marketplace listing count, an Add product action for authorized users, and a responsive table with product title, category, INR price/unit, available quantity, status, updated date, and actions. Actions are permission-sensitive: edit, pause/resume, and delete. Product form fields: title, category, price, price unit, condition, transaction mode, visibility, warranty, location, description, and image URLs (one per line). Include AI Listing Screener action and its recommendation/result notice. Include save/cancel, validation and API error, loading, no products state, and delete confirmation. On mobile convert rows to readable stacked listing cards or provide an intentionally scrollable table.

### 5. Inventory

Four KPI cards: products, active products, available units, out-of-stock variants. Main variant inventory table: product, variant/SKU, available, reserved, committed; optionally Adjust action when authorized. A separate stock batch table: product/variant, batch, remaining quantity, expiry, status. Adjust flow edits absolute available stock with save/cancel. Add loading/error/empty states to each data area.

### 6. Orders

A scannable list of order cards, 10 per page, with order number, buyer, created date, line items and unit prices, delivery method, payment method, total, order status and payment status badges. Show only valid next-step actions according to current order/payment state (confirm, processing, ship, complete, cancel); show cancellation confirmation. For shipped orders include buyer handover PIN and confirm handover. For paid online pending/confirmed/processing orders show a support note for cancellation/refund. Include refresh, pagination, loading, empty, and error states. Make totals and next action easy to spot.

### 7. Customers

A paginated table of buyer summaries: buyer name or user ID, order count, most recent order. Explain that contact details are not included. Refresh/Retry, loading, error, and no customers states. Do not add customer contact data or invented profile actions.

### 8. Settlements

Read-only paginated settlement table with settlement reference/order, gross amount, fees/tax, net payout, payout mode, status, created/settled dates. Emphasize net payout without implying it can be requested or edited. Refresh/Retry, loading, error, and empty states.

### 9. Coupons, flash sales, disputes, loyalty

Shared page title “Promotions, Disputes & Loyalty”, four count cards, and accessible tabs: Coupons, Flash Sales, Disputes, Loyalty. Coupons creation includes code, title, type, value, minimum order and applicable product selection; list cards show code/title, discount and status. Flash sale creation includes title, discount type/value, start/end datetime and applicable products; list cards show dates/status. Disputes list shows reason/type, status, description and associated order/listing. Loyalty list shows program name, status, description/reward. Clearly show permission messaging where management requires “Manage Commerce Orders”. Use form validation, inline notices, empty/loading/error states, and status badges.

### 10. Pickup verification, bulk orders, commissions, capacity

Shared module with title “Pickup Verification, Bulk Orders, Commissions & Capacity”, four count cards, and tabs for Pickup Verify, Bulk Orders, Commission Rules, Production Capacity.

- Pickup Verify: form for order number, QR token and optional collector PIN, with Verify action; adjacent group-buy orders list with order/deal and fulfillment status.
- Bulk Orders: list wholesale/event order code, title/customer/category, quantity and status. Authorized users can Confirm or Dispatch.
- Commission Rules: authorized form for rule name, category, fee percent; list rules with category/fee and Delete action. Show permission-required state when user cannot manage.
- Production Capacity: form for product ID, date, max capacity; list product/date, reserved/max, available or sold-out status. Explain when vendor context is required.

### 11. GST, Khata, bookings and group-buy operations

Title “Vendor GST Billing, Khata Ledger, Bookings & Group-Buy Ops”, four stats: GST invoices/taxable amount, Khata parties/receivable, customer bookings, group-buy deals/settlements. Tabs: GST Profile & Invoices; Vendor Khata Ledger; Customer Bookings; Group-Buy Deals & Payouts.

- GST tab: GSTIN update form; create tax invoice with customer/community and invoice total; invoice list and GST summary. Registered-vendor requirement state.
- Khata tab: party ledger and receivable summary, with relevant vendor/customer party actions and payment/ledger detail if available.
- Bookings tab: direct customer service booking list with statuses and dates.
- Group-buy tab: deals and associated settlement/payout records.

Keep financial controls clear, form labels explicit, currency formatted in INR, and mutation success/error feedback visible. Represent only data actually returned.

### 12. Society Procurement

Supplier portal with six tabs: Open RFQs, Auctions, My Quotes, Purchase Orders, Catalogue, Reliability; show counts in tab labels and linked supplier profile. If not linked to a supplier account, show a helpful setup empty state.

- RFQs: cards with request title/number, deadline, delivery location, requested item/quantity/unit, per-unit quote inputs and Submit Quote. Show submitted quote total/status.
- Auctions: cards with RFQ title, lowest bid, rank/bid count, total bid input, Bid and Withdraw.
- My Quotes: RFQ, total, delivery date, status, withdraw when allowed.
- Purchase Orders: PO number, total, delivery address/deadline, status, Confirm Order when sent.
- Catalogue: add wholesale product form (name, unit, wholesale price, MOQ), product cards and stock toggle.
- Reliability: feedback event/date/notes and supplier response; allow a reply when unanswered.

Include refresh, loading, errors, success notices, and tab-specific empty states.

### 13. Mana Fresh Vendor Operations

Title “Mana Fresh Vendor Operations”; vendor ID context and Refresh action. Tabs: Summary & Capabilities; Catalog, Pricing & Bank; Batches & QC; Deliveries & Stock; Picklists & Settlements. Summary shows counts for staff memberships, approved capabilities, active deliveries, and picklists.

- Summary & Capabilities: apply for Fresh capability (capability type, FSSAI number), current capability status list; compliance document type and document URL submission, verification statuses.
- Catalog, Pricing & Bank: CSV catalog textarea/import; WhatsApp photo-caption parser textarea/action; pricing simulator with product ID/cost and result; payout bank account form for holder, bank, account number, IFSC.
- Batches & QC: create processing/kitchen batch with product ID and raw input quantity; batch list with batch number, product, input/yield, status, Approve QC or Quarantine.
- Deliveries & Stock: warehouse stock update with SKU, location, available qty; delivery list with order/customer/address/slot/items, COD amount, status, OTP and Verify Handover.
- Picklists & Settlements: picklist reference, manifest date, order/item counts/status; weekly Fresh settlement reference, net payable, status.

Use clear food-safety/compliance cues but keep statuses factual. Strongly distinguish risky destructive or financial actions. Show success/error banners and loading/empty states.

### 14. Merchant Verticals & AdTech

Page title and description for Fresh Kitchen meal plans, Jewellery storefront listings, sponsored campaigns and vouchers. Two-column desktop layout: Fresh Kitchen Meal Plans (name and price per meal) and AdTech & Vouchers (campaign/voucher title, code/brand, discount or status), with nearby jewellery vendors listed by shop name and Jewellery badge. Refresh, loading, and sensible empty states.

### 15. Analytics Hub

Use the shared analytics hub view for vendor/store analytics: orders, fulfillment velocity, active listings, commerce performance. Provide clear time/context controls and readable charts/cards only for data actually available from the analytics client; include empty/loading/error states and consistent chart colors from the Mana palette.

### 16. Workforce & Staff

Use a workforce summary dashboard for store staff, delivery executives and operational assignments. Include organization name, total employees, active employees, present today, pending leaves, employee list, assignments, loading and error states. Preserve the connected workforce view’s real fields and actions.

## Interaction and state requirements

Design complete states, not only the ideal populated screen:

- Loading/skeleton or centered spinner; avoid layout jumps.
- Empty states with a short explanation and relevant next step where possible.
- Error banners with Retry/Refresh when supported; success notices after mutations.
- Disabled and busy button states with clear labels.
- Permission-denied/permission-required states that explain what capability is missing.
- Confirmation for cancellation/deletion; avoid misleading actions for read-only settlements.
- Status badges with text plus color (never color alone).
- Persistent form labels, inline validation, helper text for units/format, and keyboard focus indication.
- Tables need captions, clear header hierarchy, sensible alignment (numbers right-aligned), pagination, and mobile treatment.
- Keep navigation and active tab state obvious. Use real button/tab semantics and visible keyboard focus.

## Responsive behavior and CSS direction

At 1280px+, use a persistent sidebar and content max width around 1280px. At 768–1279px, keep a compact/collapsible sidebar and reduce multi-column KPI grids to two columns. Under 768px, use drawer navigation, stack page header actions, stack KPI cards, turn dense cards/forms into one column, and keep buttons comfortably tappable. Tables may scroll horizontally inside their card or switch to stacked records; never shrink text to unreadability. Long forms should group related fields and use one column on narrow screens. Avoid fixed widths that cause overflow, especially in tab rows and forms.

Use CSS that establishes shared component primitives and page rhythm instead of one-off styles: semantic tokens, consistent focus-visible ring, hover/pressed/disabled states, table row separators, card padding, banners, badges, and responsive breakpoints. Motion should be subtle and respect reduced-motion preferences. Keep contrast accessible and all important labels visible.

## Output requested from Stitch

Generate a cohesive high-fidelity design system and responsive screen designs for the full portal, including the application shell and the modules listed above. Prioritize the Overview, Orders, Products, Inventory, Store and Settlements screens as the core seller journey, then show the specialized modules using the same shared components. Preserve the exact content categories, controls and permission boundaries described here. Do not invent payout actions, customer contact details, backend values, or unsupported capabilities.
