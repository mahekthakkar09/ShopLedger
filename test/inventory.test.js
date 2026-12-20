'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

function pendingOrderDb() {
  const product = { id: 42, sku: 'SKU-42', name: 'Test product', hsn: '0000', price: 10, stock: 5, reserved: 1 };
  const item = { id: product.id, sku: product.sku, name: product.name, hsn: product.hsn, price: product.price, qty: 2 };
  const order = { id: 1001, status: 'pending', paymentMode: 'cash', items: [item] };
  return { db: { products: [product], orders: [order], customers: [] }, product: product, order: order, items: [item] };
}

test('FIXED BEHAVIOUR: inventory.check allows exactly one sellable unit and rejects more', function () {
  const products = [{ id: 1, name: 'One left', stock: 1, reserved: 0 }];

  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 1 }]), { ok: true });
  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 2 }]), {
    ok: false,
    msg: 'One left is out of stock (1 sellable available)'
  });
  assert.deepEqual(inventory.check(products, [{ id: 1, qty: 0 }]), { ok: true });
});

test('FIXED BEHAVIOUR: inventory.check allows the remaining unit after reservations', function () {
  const products = [{ id: 2, name: 'Reserved stock', stock: 4, reserved: 3 }];

  assert.deepEqual(inventory.check(products, [{ id: 2, qty: 1 }]), { ok: true });
});

test('FIXED BEHAVIOUR: cancelling a pending route-shaped order restores committed stock', function () {
  const fixture = pendingOrderDb();
  const product = fixture.product;

  const before = { stock: product.stock, reserved: product.reserved };
  inventory.reserve(fixture.db.products, fixture.items);
  const afterReserve = { stock: product.stock, reserved: product.reserved };
  const cancelled = orders.cancel(fixture.db, fixture.order.id, 'characterization test');
  const afterCancel = { stock: product.stock, reserved: product.reserved };

  assert.deepEqual(before, { stock: 5, reserved: 1 });
  assert.deepEqual(afterReserve, { stock: 3, reserved: 1 });
  assert.equal(cancelled.ok, true);
  assert.equal(fixture.order.status, 'cancelled');
  assert.deepEqual(afterCancel, { stock: 5, reserved: 1 });
});

test('FIX REQUIRED: inventory.check allows exactly the remaining sellable quantity, never more', function () {
  const products = [{ id: 7, name: 'Reserved stock', stock: 4, reserved: 3 }];

  assert.deepEqual(inventory.check(products, [{ id: 7, qty: 1 }]), { ok: true });
  assert.deepEqual(inventory.check(products, [{ id: 7, qty: 2 }]), {
    ok: false,
    msg: 'Reserved stock is out of stock (1 sellable available)'
  });
});

test('FIX REQUIRED: cancelling restores committed stock exactly once', function () {
  const product = { id: 7, sku: 'SKU-7', name: 'Reserved stock', hsn: '0000', price: 10, stock: 4, reserved: 3 };
  const item = { id: product.id, sku: product.sku, name: product.name, hsn: product.hsn, price: product.price, qty: 1 };
  const order = { id: 1002, status: 'pending', paymentMode: 'cash', items: [item] };
  const db = { products: [product], orders: [order], customers: [] };
  const before = { stock: product.stock, reserved: product.reserved };

  inventory.reserve(db.products, order.items);
  const afterReserve = { stock: product.stock, reserved: product.reserved };
  const cancelled = orders.cancel(db, order.id, 'correct behavior test');
  const afterCancel = { stock: product.stock, reserved: product.reserved };
  const secondCancel = orders.cancel(db, order.id, 'repeat cancellation test');
  const afterSecondCancel = { stock: product.stock, reserved: product.reserved };

  assert.deepEqual(before, { stock: 4, reserved: 3 });
  assert.deepEqual(afterReserve, { stock: 3, reserved: 3 });
  assert.equal(cancelled.ok, true);
  assert.deepEqual(afterCancel, { stock: 4, reserved: 3 });
  assert.equal(secondCancel.ok, false);
  assert.deepEqual(afterSecondCancel, { stock: 4, reserved: 3 });
});

