'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

function figuresFor(order) {
  const checkout = pricing.computeTotals(order.items, order.coupon);
  const printed = invoice.computeInvoiceFigures(order);
  return { checkout, printed };
}

test('FIXED BEHAVIOUR: order #1001 uses supplied 5% and 18% GST rates without a coupon', function () {
  const order = {
    coupon: '',
    items: [
      { id: 8, name: 'Assam CTC Masala Chai 250g', sku: 'BEV-001', hsn: '0902', price: 140, qty: 2, gstRate: 18 },
      { id: 2, name: 'Unpolished Toor Dal 1kg', sku: 'GRN-002', hsn: '0713', price: 165, qty: 2, gstRate: 5 }
    ]
  };
  const { checkout, printed } = figuresFor(order);

  assert.deepEqual(
    { subtotal: printed.subtotal, discount: printed.discount, tax: printed.tax, cgst: printed.cgst, sgst: printed.sgst, total: printed.total },
    { subtotal: 610, discount: 0, tax: 66.9, cgst: 33.45, sgst: 33.45, total: 676.9 }
  );
  assert.deepEqual(printed.rows.map(function (row) { return [row.gstPercent, row.lineTax]; }), [[18, 50.4], [5, 16.5]]);
  assert.deepEqual([checkout.subtotal, checkout.discount, checkout.tax, checkout.total], [610, 0, 66.9, 676.9]);
});

test('FIXED BEHAVIOUR: order #1002 applies SAVE10 before tax', function () {
  const order = {
    coupon: 'SAVE10',
    items: [
      { id: 1, name: 'Indrayani Basmati Rice 5kg', sku: 'GRN-001', hsn: '1006', price: 640, qty: 1, gstRate: 5 },
      { id: 4, name: 'Cold-Pressed Sunflower Oil 1L', sku: 'OIL-001', hsn: '1512', price: 190, qty: 2, gstRate: 5 }
    ]
  };
  const { checkout, printed } = figuresFor(order);

  assert.deepEqual(
    { subtotal: printed.subtotal, discount: printed.discount, tax: printed.tax, cgst: printed.cgst, sgst: printed.sgst, total: printed.total },
    { subtotal: 1020, discount: 102, tax: 45.9, cgst: 22.95, sgst: 22.95, total: 963.9 }
  );
  assert.deepEqual(printed.rows.map(function (row) { return [row.gstPercent, row.lineTax]; }), [[5, 28.8], [5, 17.1]]);
  assert.deepEqual([checkout.subtotal, checkout.discount, checkout.tax, checkout.total], [1020, 102, 45.9, 963.9]);
});

test('FIXED BEHAVIOUR: order #1004 caps SAVE10 at 150 before tax', function () {
  const order = {
    coupon: 'SAVE10',
    items: [
      { id: 5, name: 'Cold-Pressed Groundnut Oil 5L', sku: 'OIL-002', hsn: '1508', price: 1120, qty: 2, gstRate: 5 }
    ]
  };
  const { checkout, printed } = figuresFor(order);

  assert.deepEqual(
    { subtotal: printed.subtotal, discount: printed.discount, tax: printed.tax, cgst: printed.cgst, sgst: printed.sgst, total: printed.total },
    { subtotal: 2240, discount: 150, tax: 104.5, cgst: 52.25, sgst: 52.25, total: 2194.5 }
  );
  assert.deepEqual(printed.rows.map(function (row) { return [row.gstPercent, row.lineTax]; }), [[5, 104.5]]);
  assert.deepEqual([checkout.subtotal, checkout.discount, checkout.tax, checkout.total], [2240, 150, 104.5, 2194.5]);
});

test('FIXED BEHAVIOUR: order #1008 with 18% items and no coupon matches checkout', function () {
  const order = {
    coupon: '',
    items: [
      { id: 8, name: 'Assam CTC Masala Chai 250g', sku: 'BEV-001', hsn: '0902', price: 140, qty: 1, gstRate: 18 },
      { id: 12, name: 'Kokum Sherbet Concentrate 750ml', sku: 'BEV-003', hsn: '2106', price: 180, qty: 2, gstRate: 18 }
    ]
  };
  const { checkout, printed } = figuresFor(order);

  assert.deepEqual(
    { subtotal: printed.subtotal, discount: printed.discount, tax: printed.tax, cgst: printed.cgst, sgst: printed.sgst, total: printed.total },
    { subtotal: 500, discount: 0, tax: 90, cgst: 45, sgst: 45, total: 590 }
  );
  assert.deepEqual(printed.rows.map(function (row) { return [row.gstPercent, row.lineTax]; }), [[18, 25.2], [18, 64.8]]);
  assert.deepEqual([checkout.subtotal, checkout.discount, checkout.tax, checkout.total], [500, 0, 90, 590]);
});

test('FIX REQUIRED: invoice uses checkout HSN slabs and post-discount figures for saved order items', function () {
  // Persisted order lines contain price, qty, and HSN; checkout resolves their slab without gstRate.
  const orders = [
    {
      id: 1001,
      coupon: '',
      items: [
        { id: 8, name: 'Assam CTC Masala Chai 250g', sku: 'BEV-001', hsn: '0902', price: 140, qty: 2 },
        { id: 2, name: 'Unpolished Toor Dal 1kg', sku: 'GRN-002', hsn: '0713', price: 165, qty: 2 }
      ]
    },
    {
      id: 1002,
      coupon: 'SAVE10',
      items: [
        { id: 1, name: 'Indrayani Basmati Rice 5kg', sku: 'GRN-001', hsn: '1006', price: 640, qty: 1 },
        { id: 4, name: 'Cold-Pressed Sunflower Oil 1L', sku: 'OIL-001', hsn: '1512', price: 190, qty: 2 }
      ]
    },
    {
      id: 1004,
      coupon: 'SAVE10',
      items: [
        { id: 5, name: 'Cold-Pressed Groundnut Oil 5L', sku: 'OIL-002', hsn: '1508', price: 1120, qty: 2 }
      ]
    },
    {
      id: 1008,
      coupon: '',
      items: [
        { id: 8, name: 'Assam CTC Masala Chai 250g', sku: 'BEV-001', hsn: '0902', price: 140, qty: 1 },
        { id: 12, name: 'Kokum Sherbet Concentrate 750ml', sku: 'BEV-003', hsn: '2106', price: 180, qty: 2 }
      ]
    }
  ];

  orders.forEach(function (order) {
    const checkout = pricing.computeTotals(order.items, order.coupon);
    const printed = invoice.computeInvoiceFigures(order);
    assert.deepEqual(
      {
        subtotal: printed.subtotal,
        discount: printed.discount,
        tax: printed.tax,
        cgst: printed.cgst,
        sgst: printed.sgst,
        total: printed.total,
        rows: printed.rows.map(function (row) { return [row.hsn, row.gstPercent, row.lineTax]; })
      },
      {
        subtotal: checkout.subtotal,
        discount: checkout.discount,
        tax: checkout.tax,
        cgst: checkout.cgst,
        sgst: checkout.sgst,
        total: checkout.total,
        rows: checkout.lines.map(function (line) { return [line.hsn, line.gstPercent, line.tax]; })
      },
      'Order #' + order.id + ' invoice figures should match checkout'
    );
  });
});


