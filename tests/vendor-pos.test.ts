import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildVendorCatalogItems,
  buildVendorCounterReceiptHtml,
  buildWhatsAppBillLink,
  computeVendorBill,
  matchCatalogItemByCode,
} from '../src/lib/vendorPos.ts';

test('buildVendorCatalogItems merges commerce variants and store listings and matches barcode/SKU', () => {
  const catalog = buildVendorCatalogItems(
    [
      {
        id: 'p1',
        name: 'Toor Dal',
        category: 'Pulses',
        variants: [{ id: 'v1', variantName: '1kg', sku: 'DAL-1KG', availableStock: 12 }],
      },
    ],
    [{ id: 9, title: 'Cold Pressed Oil', price: 240, priceUnit: 'L', category: 'Oils', availableQuantity: 4 } as never],
  );
  assert.equal(catalog.length, 2);
  assert.equal(matchCatalogItemByCode(catalog, 'dal-1kg')?.key, 'var:v1');
  assert.equal(matchCatalogItemByCode(catalog, 'Cold Pressed Oil')?.key, 'lst:9');
});

test('computeVendorBill calculates loose decimal weights, GST and cash change', () => {
  const summary = computeVendorBill(
    [{ quantity: 1.5, unitPrice: 100, gstRate: 5 }],
    200,
  );
  assert.equal(summary.taxable, 150);
  assert.equal(summary.gstAmount, 7.5);
  assert.equal(summary.grandTotal, 157.5);
  assert.equal(summary.changeAmount, 42.5);
});

test('receipt and WhatsApp link format safely', () => {
  const html = buildVendorCounterReceiptHtml({
    reference: 'INV/26-27/0001',
    businessName: 'Mana Fresh <Store>',
    customerName: 'Asha',
    paymentMode: 'UPI',
    lines: [{ key: '1', label: 'Apple', category: 'Fruit', unit: 'kg', unitPrice: 120, gstRate: 0, availableStock: 5, quantity: 1.25 }],
    summary: { taxable: 150, gstAmount: 0, grandTotal: 150, changeAmount: 0 },
  });
  assert.ok(html.includes('INV/26-27/0001'));
  assert.ok(!html.includes('<Store>'));

  const wa = buildWhatsAppBillLink({ phone: '9876543210', customerName: 'Asha', reference: 'INV-1', total: 150, mode: 'KHATA' });
  assert.ok(wa.startsWith('https://wa.me/919876543210?text='));
});
