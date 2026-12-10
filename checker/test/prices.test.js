import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickPrice, saving } from '../../shared/prices.js';

const offer = (product, country, stock = 'Y', ship = 10, known = true) =>
  ({ product, country, stock, price: product + ship, shipping: ship.toFixed(2), shipping_known: known });
const answer = (prices, id = '42') => ({ items: [{ external_id: id, url: 'https://boardgameprices.co.uk/item/show/1/x?utm_source=a', prices }] });

test('pickPrice: cheapest delivered to Greece wins, shipping included', () => {
  const r = pickPrice('42', answer([offer(30, 'DE', 'Y', 15), offer(38, 'GR', 'Y', 0), offer(20, 'GR', 'N', 0)]));
  assert.deepEqual(r, { bgg_id: '42', price: 38, shipping: 0, country: 'GR', in_stock: true, url: 'https://boardgameprices.co.uk/item/show/1/x', shops: 3, gr_shops: 2 });
});

test('pickPrice: cheap foreign shop wins when shipping keeps it cheaper', () => {
  const r = pickPrice('42', answer([offer(20, 'RO', 'Y', 8), offer(35, 'GR', 'Y', 0)]));
  assert.equal(r.country, 'RO');
  assert.equal(r.price, 28);
  assert.equal(r.shipping, 8);
});

test('pickPrice: known shipping beats unknown, in stock beats out of stock', () => {
  assert.equal(pickPrice('42', answer([offer(10, 'US', 'Y', 0, false), offer(40, 'DE')])).country, 'DE');
  const r = pickPrice('42', answer([offer(10, 'US', 'Y', 0, false)]));
  assert.equal(r.price, 10);
  assert.equal(r.shipping, null);
  const o = pickPrice('42', answer([offer(25, 'CA', 'N')]));
  assert.equal(o.price, 35);
  assert.equal(o.in_stock, false);
});

test('pickPrice: nothing found / other game ignored', () => {
  assert.equal(pickPrice('42', { items: [] }).price, null);
  assert.equal(pickPrice('42', answer([offer(20, 'GR')], '99')).price, null);
  assert.equal(pickPrice('42', null).shops, 0);
});

test('saving', () => {
  assert.equal(saving(30, 40), 0.25);
  assert.equal(saving(30, null), null);
  assert.equal(saving(0, 40), null);
});
