var express = require('express');
var store = require('../lib/store');
var inventory = require('../lib/inventory');
var tax = require('../lib/tax');
var config = require('../config');
var coupons = require('../lib/coupons');

var router = express.Router();

router.get('/products', function (req, res) {
  var db = store.read();
  var category = req.query.category;
  var search = (req.query.search || '').toLowerCase().trim();

  var list = (db.products || []).map(function (p) {
    return {
      id: p.id,
      sku: p.sku || ('SKU-' + p.id),
      name: p.name,
      category: p.category || 'General',
      unit: p.unit || 'unit',
      hsn: p.hsn || '',
      gstPercent: tax.getSlabPercent(p),
      price: p.price,
      stock: p.stock,
      reserved: p.reserved || 0,
      sellable: inventory.getSellableStock(p),
      reorderLevel: p.reorderLevel || 10
    };
  });

  if (category && category !== 'all') {
    list = list.filter(function (p) {
      return p.category.toLowerCase() === category.toLowerCase();
    });
  }

  if (search) {
    list = list.filter(function (p) {
      return p.name.toLowerCase().indexOf(search) !== -1 ||
        p.sku.toLowerCase().indexOf(search) !== -1 ||
        p.hsn.indexOf(search) !== -1;
    });
  }

  res.json(list);
});


router.post('/products', function (req, res) {
  var body = req.body || {};
  var name = typeof body.name === 'string' ? body.name.trim() : '';
  var sku = typeof body.sku === 'string' ? body.sku.trim().toUpperCase() : '';
  var category = typeof body.category === 'string' ? body.category.trim() : '';
  var hsn = typeof body.hsn === 'string' ? body.hsn.trim() : '';

  function numericValue(value) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return NaN;
    return Number(value);
  }

  var gstPercent = numericValue(body.gstRate);
  var price = numericValue(body.price);
  var stock = numericValue(body.stock);
  var hasTwoDecimals = function (value) {
    return Math.abs(value * 100 - Math.round(value * 100)) < 0.0000001;
  };

  if (!name || name.length > 120) return res.status(400).json({ error: 'Product name is required and must be at most 120 characters' });
  if (!/^[A-Z0-9][A-Z0-9._/-]{0,39}$/.test(sku)) return res.status(400).json({ error: 'Enter a valid SKU of up to 40 letters, numbers, dots, underscores, slashes or hyphens' });
  if (!category || category.length > 80) return res.status(400).json({ error: 'Category is required and must be at most 80 characters' });
  if (!/^\d{4}(\d{2}){0,2}$/.test(hsn)) return res.status(400).json({ error: 'HSN must contain 4, 6 or 8 digits' });
  if (!isFinite(gstPercent) || gstPercent < 0 || gstPercent > 100 || !hasTwoDecimals(gstPercent)) return res.status(400).json({ error: 'GST rate must be between 0 and 100 with at most two decimal places' });
  if (!isFinite(price) || price < 0 || !hasTwoDecimals(price)) return res.status(400).json({ error: 'Unit price must be nonnegative with at most two decimal places' });
  if (!Number.isSafeInteger(stock) || stock < 0) return res.status(400).json({ error: 'Initial stock must be a nonnegative whole number' });

  var db = store.read();
  if (db.products.some(function (product) {
    return String(product.sku || '').trim().toUpperCase() === sku;
  })) {
    return res.status(409).json({ error: 'A product with this SKU already exists' });
  }

  var nextId = db.products.reduce(function (max, product) {
    var id = Number(product.id);
    return Number.isSafeInteger(id) && id > max ? id : max;
  }, 0) + 1;
  var product = {
    id: nextId,
    name: name,
    sku: sku,
    category: category,
    unit: 'unit',
    hsn: hsn,
    gstRate: gstPercent / 100,
    price: price,
    stock: stock,
    reserved: 0,
    reorderLevel: config.inventory.defaultReorderLevel
  };
  db.products.push(product);
  store.appendAudit(db, 'PRODUCT_CREATED', 'Product #' + product.id + ' (' + product.sku + ')');
  store.write(db);
  res.status(201).json(product);
});

router.get('/coupons', function (req, res) {
  res.json(coupons.listActive());
});

module.exports = router;
