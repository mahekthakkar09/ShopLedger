'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

function createStoreFixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shopledger-store-'));
  const appDir = path.join(root, 'app');
  const libDir = path.join(appDir, 'lib');
  const dataDir = path.join(appDir, 'data');
  const storePath = path.join(libDir, 'store.js');
  const dbPath = path.join(dataDir, 'db.json');
  fs.mkdirSync(libDir, { recursive: true });
  fs.copyFileSync(path.join(__dirname, '..', 'lib', 'store.js'), storePath);
  const store = require(storePath);
  t.after(function () {
    delete require.cache[require.resolve(storePath)];
    fs.rmSync(root, { recursive: true, force: true });
  });
  return { store, storePath, dataDir, dbPath };
}

test('initializes a missing database and its directory with the default structure', function (t) {
  const fixture = createStoreFixture(t);
  assert.equal(fs.existsSync(fixture.dataDir), false);

  const db = fixture.store.read();
  assert.deepEqual(db, {
    products: [], orders: [], customers: [], settlements: [], auditLog: [],
    nextOrderId: 1001, nextSettlementId: 501
  });
  assert.deepEqual(JSON.parse(fs.readFileSync(fixture.dbPath, 'utf8')), db);
});

test('initializes inside an existing mounted data directory without replacing its contents', function (t) {
  const fixture = createStoreFixture(t);
  fs.mkdirSync(fixture.dataDir, { recursive: true });
  const marker = path.join(fixture.dataDir, 'volume-marker');
  fs.writeFileSync(marker, 'retained');

  fixture.store.read();

  assert.equal(fs.existsSync(fixture.dbPath), true);
  assert.equal(fs.readFileSync(marker, 'utf8'), 'retained');
});

test('preserves an existing database on read and persists subsequent writes', function (t) {
  const fixture = createStoreFixture(t);
  fs.mkdirSync(fixture.dataDir, { recursive: true });
  const existing = {
    products: [{ id: 1, sku: 'TEST-1', stock: 2 }],
    orders: [], customers: [], settlements: [], auditLog: [],
    nextOrderId: 1001, nextSettlementId: 501,
    extraField: 'preserved'
  };
  const originalText = JSON.stringify(existing, null, 4) + '\n';
  fs.writeFileSync(fixture.dbPath, originalText);
  const db = fixture.store.read();
  assert.equal(fs.readFileSync(fixture.dbPath, 'utf8'), originalText);
  assert.deepEqual(db, existing);

  db.products[0].stock = 3;
  fixture.store.write(db);
  delete require.cache[require.resolve(fixture.storePath)];
  const reloaded = require(fixture.storePath).read();
  assert.equal(reloaded.products[0].stock, 3);
  assert.equal(reloaded.extraField, 'preserved');
});

test('can write before the first read when the data directory is missing', function (t) {
  const fixture = createStoreFixture(t);
  fixture.store.write({ products: [{ id: 1, sku: 'TEST-1' }] });
  assert.equal(fixture.store.read().products[0].sku, 'TEST-1');
  assert.equal(fixture.store.read().nextOrderId, 1001);
});
