'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const express = require('express');
const store = require('../lib/store');
const productRoutes = require('../routes/products');
const orderRoutes = require('../routes/orders');
const reportRoutes = require('../routes/reports');

async function createFixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-products-'));
  fs.mkdirSync(path.join(dir, 'lib'));
  fs.mkdirSync(path.join(dir, 'data'));
  const storePath = path.join(dir, 'lib', 'store.js');
  const dbPath = path.join(dir, 'data', 'db.json');
  fs.copyFileSync(path.join(__dirname, '..', 'lib', 'store.js'), storePath);
  fs.writeFileSync(dbPath, JSON.stringify({
    products: [], orders: [], customers: [], settlements: [], auditLog: [],
    nextOrderId: 1001, nextSettlementId: 501
  }));
  const diskStore = require(storePath);
  t.mock.method(store, 'read', diskStore.read);
  t.mock.method(store, 'write', diskStore.write);

  const app = express();
  app.use(express.json());
  app.use('/api', productRoutes, orderRoutes, reportRoutes);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async function () {
    await new Promise(function (resolve) { server.close(resolve); });
    delete require.cache[require.resolve(storePath)];
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const base = 'http://127.0.0.1:' + server.address().port;
  return {
    dbPath: dbPath,
    read: diskStore.read,
    request: async function (url, body) {
      const response = await fetch(base + url, body === undefined ? {} : {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });
      return { status: response.status, body: await response.json() };
    }
  };
}

function productInput(overrides) {
  return Object.assign({
    name: 'Test Rice', sku: 'rice-001', category: 'Grains', hsn: '1006',
    gstRate: 12.5, price: 100, stock: 2
  }, overrides || {});
}

test('creates a product with normalized fields and returns it in the catalog', async function (t) {
  const fixture = await createFixture(t);
  const created = await fixture.request('/api/products', productInput({ name: ' Test Rice ', sku: ' rice-001 ' }));
  assert.equal(created.status, 201);
  assert.equal(created.body.name, 'Test Rice');
  assert.equal(created.body.sku, 'RICE-001');
  assert.equal(created.body.gstRate, 0.125);
  assert.equal(created.body.reserved, 0);
  const catalog = await fixture.request('/api/products');
  assert.equal(catalog.status, 200);
  assert.equal(catalog.body[0].gstPercent, 12.5);
  assert.equal(catalog.body[0].sellable, 2);
});

test('rejects duplicate SKUs regardless of case and whitespace', async function (t) {
  const fixture = await createFixture(t);
  assert.equal((await fixture.request('/api/products', productInput())).status, 201);
  assert.equal((await fixture.request('/api/products', productInput({ sku: ' RICE-001 ' }))).status, 409);
  assert.equal(fixture.read().products.length, 1);
});

test('rejects invalid product fields without writing a product', async function (t) {
  const fixture = await createFixture(t);
  for (const change of [
    { name: ' ' }, { sku: '' }, { category: '' }, { hsn: '12x4' },
    { gstRate: -1 }, { gstRate: 101 }, { gstRate: '' },
    { price: -1 }, { price: 'not a number' }, { stock: -1 }, { stock: 1.5 }
  ]) {
    const response = await fixture.request('/api/products', productInput(change));
    assert.equal(response.status, 400, JSON.stringify(change));
  }
  assert.equal(fixture.read().products.length, 0);
  assert.equal(fixture.read().auditLog.length, 0);
});

test('persists products and audit entries to the JSON store', async function (t) {
  const fixture = await createFixture(t);
  const first = await fixture.request('/api/products', productInput());
  const second = await fixture.request('/api/products', productInput({ sku: 'RICE-002' }));
  assert.equal(first.status, 201);
  assert.equal(second.status, 201);
  assert.notEqual(first.body.id, second.body.id);
  const saved = JSON.parse(fs.readFileSync(fixture.dbPath, 'utf8'));
  assert.equal(saved.products.length, 2);
  assert.equal(saved.products[0].stock, 2);
  assert.equal(saved.auditLog[0].action, 'PRODUCT_CREATED');
  assert.equal(fixture.read().products[1].sku, 'RICE-002');
});

test('uses the entered GST rate in preview, checkout and saved order', async function (t) {
  const fixture = await createFixture(t);
  const product = (await fixture.request('/api/products', productInput())).body;
  const items = [{ id: product.id, qty: 1 }];
  const preview = await fixture.request('/api/pricing/preview', { items: items });
  assert.equal(preview.body.totals.tax, 12.5);
  assert.equal(preview.body.totals.lines[0].gstPercent, 12.5);
  const order = await fixture.request('/api/orders', { items: items, paymentMode: 'cash' });
  assert.equal(order.status, 201);
  assert.equal(order.body.tax, 12.5);
  assert.equal(order.body.total, 112.5);
  assert.equal(order.body.items[0].gstRate, 0.125);
  assert.equal(fixture.read().products[0].stock, 1);
});
