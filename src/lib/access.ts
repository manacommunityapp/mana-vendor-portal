const VENDOR_ROUTE_MAP: Record<string, string> = {
  '/pos': 'pos',
  '/orders': 'orders',
  '/dispatch': 'dispatch',
  '/products': 'products',
  '/store': 'store',
  '/inventory': 'inventory',
  '/settlements': 'settlements',
  '/promotions': 'promotions',
  '/coupons': 'promotions',
  '/flash-sales': 'flash-sales',
  '/disputes': 'disputes',
  '/loyalty': 'loyalty',
  '/pickup-scanner': 'pickup-scanner',
  '/bulk-orders': 'bulk-orders',
  '/commission-rules': 'commission-rules',
  '/capacity': 'capacity',
  '/gst-khata': 'gst-khata',
  '/customers': 'customers',
  '/procurement': 'procurement',
  '/fresh': 'fresh',
  '/verticals': 'verticals',
  '/workforce': 'workforce',
};

export function resolveVendorItem(pathname: string): string {
  if (pathname === '/analytics' || pathname.startsWith('/analytics/')) return 'analytics';
  return Object.hasOwn(VENDOR_ROUTE_MAP, pathname) ? VENDOR_ROUTE_MAP[pathname] : 'overview';
}

export function getVendorCapabilities(user: { communityId?: number | string | null; permissions?: readonly string[] | null }) {
  const perms = user.permissions ?? [];
  return {
    canViewOrders: Boolean(user.communityId) && perms.includes('View Marketplace'),
    canViewSettlements: perms.includes('View Commerce Settlements'),
    canViewCustomers: perms.includes('View Commerce Orders'),
    canCreateListing: perms.includes('Create Listing'),
    canDeleteListing: perms.includes('Delete Listing'),
    canManageInventory: perms.includes('Manage Commerce Inventory'),
  };
}
