'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const orders = require('../lib/orders');
const dates = require('../lib/dates');
const ledger = require('../lib/ledger');

function sampleOrders() {
  return [
    { id: 1, date: '15/03/2022' },
    { id: 2, date: '30/01/2022' },
    { id: 3, date: '28/12/2021' }
  ];
}

function settlementDb() {
  return {
    customers: [{
      id: 1,
      name: 'Meera Joshi',
      openingBalance: 450,
      totalBilled: 1982.01,
      totalSettled: 1200,
      balance: 1232.01
    }],
    nextSettlementId: 501,
    settlements: []
  };
}

test('FIXED BEHAVIOUR: orders.list sorts newest first by real calendar date', function () {
  const db = { orders: sampleOrders() };

  const result = orders.list(db);

  assert.deepEqual(result.map(function (order) { return order.id; }), [1, 2, 3]);
});

test('FIXED BEHAVIOUR: orders.list applies YYYY-MM-DD ranges by calendar date', function () {
  const db = { orders: sampleOrders() };

  const result = orders.list(db, { from: '2022-01-01', to: '2022-03-31' });

  assert.deepEqual(result.map(function (order) { return order.id; }), [1, 2]);
});

test('FIXED BEHAVIOUR: normalizeDateKey returns sortable ISO date keys', function () {
  assert.equal(dates.normalizeDateKey('2022-03-15'), '2022-03-15');
  assert.equal(dates.normalizeDateKey('30/01/2022'), '2022-01-30');
  assert.equal(dates.normalizeDateKey(''), '');
});

test('CURRENT BEHAVIOUR: numeric settlement amount 500 reduces Meera balance to 732.01', function () {
  const db = settlementDb();

  const result = ledger.recordSettlement(db, 1, 500, 'upi', 'numeric test');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
  assert.equal(db.settlements.length, 1);
});

test('FIXED BEHAVIOUR: string settlement amount 500 is converted before updating balance', function () {
  const db = settlementDb();

  const result = ledger.recordSettlement(db, 1, '500', 'upi', 'string test');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(typeof result.customer.totalSettled, 'number');
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
});

test('CURRENT BEHAVIOUR: zero and negative settlement amounts are rejected without changes', function () {
  const db = settlementDb();

  const zero = ledger.recordSettlement(db, 1, 0, 'upi', 'zero test');
  const negative = ledger.recordSettlement(db, 1, -50, 'upi', 'negative test');

  assert.equal(zero.ok, false);
  assert.equal(negative.ok, false);
  assert.equal(db.customers[0].totalSettled, 1200);
  assert.equal(db.customers[0].balance, 1232.01);
  assert.equal(db.settlements.length, 0);
  assert.equal(db.nextSettlementId, 501);
});

test('FIXED BEHAVIOUR: non-numeric settlement amount is rejected without changes', function () {
  const db = settlementDb();

  const result = ledger.recordSettlement(db, 1, 'not-a-number', 'upi', 'invalid test');

  assert.equal(result.ok, false);
  assert.equal(result.customer, undefined);
  assert.equal(db.customers[0].totalSettled, 1200);
  assert.equal(db.customers[0].balance, 1232.01);
  assert.equal(db.settlements.length, 0);
  assert.equal(db.nextSettlementId, 501);
});

test('FIX REQUIRED: orders.list sorts newest first by real calendar date', function () {
  const db = { orders: sampleOrders() };

  const result = orders.list(db);

  assert.deepEqual(result.map(function (order) { return order.id; }), [1, 2, 3]);
});

test('FIX REQUIRED: YYYY-MM-DD date range excludes orders outside the calendar range', function () {
  const db = { orders: sampleOrders() };

  const result = orders.list(db, { from: '2022-01-01', to: '2022-03-31' });

  assert.deepEqual(result.map(function (order) { return order.id; }), [1, 2]);
});

test('FIX REQUIRED: normalizeDateKey returns sortable ISO keys for both supported date formats', function () {
  assert.equal(dates.normalizeDateKey('2022-03-15'), '2022-03-15');
  assert.equal(dates.normalizeDateKey('15/03/2022'), '2022-03-15');
});

test('FIX REQUIRED: string settlement amount is converted before updating the balance', function () {
  const db = settlementDb();

  const result = ledger.recordSettlement(db, 1, '500', 'upi', 'string correct-behavior test');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(typeof result.customer.totalSettled, 'number');
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
  assert.equal(typeof result.settlement.amount, 'number');
});

test('FIX REQUIRED: zero, negative and non-numeric settlement amounts are rejected unchanged', function () {
  [0, -50, 'not-a-number'].forEach(function (amount) {
    const db = settlementDb();
    const result = ledger.recordSettlement(db, 1, amount, 'upi', 'invalid correct-behavior test');

    assert.equal(result.ok, false, 'amount ' + String(amount) + ' should be rejected');
    assert.equal(db.customers[0].totalSettled, 1200);
    assert.equal(db.customers[0].balance, 1232.01);
    assert.equal(db.settlements.length, 0);
    assert.equal(db.nextSettlementId, 501);
  });
});

