import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getVendorCapabilities, resolveVendorItem } from '../src/lib/access.ts';

describe('vendor routing', () => {
  it('maps seller routes and analytics subpaths', () => {
    assert.equal(resolveVendorItem('/pos'), 'pos');
    assert.equal(resolveVendorItem('/orders'), 'orders');
    assert.equal(resolveVendorItem('/dispatch'), 'dispatch');
    assert.equal(resolveVendorItem('/promotions'), 'promotions');
    assert.equal(resolveVendorItem('/flash-sales'), 'flash-sales');
    assert.equal(resolveVendorItem('/disputes'), 'disputes');
    assert.equal(resolveVendorItem('/loyalty'), 'loyalty');
    for (const route of ['/pickup-scanner', '/bulk-orders', '/commission-rules', '/capacity']) {
      assert.equal(resolveVendorItem(route), route.slice(1));
    }
    assert.equal(resolveVendorItem('/gst-khata'), 'gst-khata');
    assert.equal(resolveVendorItem('/analytics/revenue'), 'analytics');
    assert.equal(resolveVendorItem('/toString'), 'overview');
    assert.equal(resolveVendorItem('/unknown'), 'overview');
  });
});

describe('getVendorCapabilities RBAC', () => {
  it('requires both community context and View Marketplace to view orders', () => {
    assert.equal(getVendorCapabilities({ communityId: 1, permissions: ['View Marketplace'] }).canViewOrders, true);
    assert.equal(getVendorCapabilities({ communityId: null, permissions: ['View Marketplace'] }).canViewOrders, false);
    assert.equal(getVendorCapabilities({ communityId: 1, permissions: ['View Commerce Orders'] }).canViewOrders, false);
  });

  it('grants listing, inventory, customer, and settlement flags only for explicit permissions', () => {
    const empty = getVendorCapabilities({ communityId: 1, permissions: [] });
    assert.deepEqual(empty, {
      canViewOrders: false,
      canViewSettlements: false,
      canViewCustomers: false,
      canCreateListing: false,
      canDeleteListing: false,
      canManageInventory: false,
    });

    const full = getVendorCapabilities({
      communityId: 5,
      permissions: [
        'View Marketplace',
        'View Commerce Settlements',
        'View Commerce Orders',
        'Create Listing',
        'Delete Listing',
        'Manage Commerce Inventory',
      ],
    });
    assert.equal(full.canViewSettlements, true);
    assert.equal(full.canViewCustomers, true);
    assert.equal(full.canCreateListing, true);
    assert.equal(full.canDeleteListing, true);
    assert.equal(full.canManageInventory, true);
  });
});
