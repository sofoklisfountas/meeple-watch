import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pickPrice, saving, shopName, storeItemId } from '../../shared/prices.js';

const offer = (product, country, stock = 'Y', ship = 10, known = true) =>
  ({ product, country, stock, price: product + ship, shipping: ship.toFixed(2), shipping_known: known,
    link: `https://boardgameprices.co.uk/item/go?source=A&storeitemid=${product}` });
const answer = (prices, id = '42') => ({ items: [{ external_id: id, url: 'https://boardgameprices.co.uk/item/show/1/x?utm_source=a', prices }] });

test('pickPrice: Greek shop in stock wins, even when abroad is cheaper', () => {
  const r = pickPrice('42', answer([offer(20, 'RO', 'Y', 5), offer(40, 'GR', 'N', 0), offer(38, 'GR', 'Y', 3), offer(39, 'GR', 'Y', 0)]));
  assert.deepEqual(r, {
    bgg_id: '42', price: 39, shipping: 0, country: 'GR', in_stock: true, url: 'https://boardgameprices.eu/item/show/1/x',
    shop: null, shop_url: 'https://boardgameprices.co.uk/item/go?source=A&storeitemid=39', shops: 4, gr_shops: 3,
  });
});

test('pickPrice: Greek out of stock still beats abroad', () => {
  assert.equal(pickPrice('42', answer([offer(20, 'RO'), offer(50, 'GR', 'N', 0)])).price, 50);
});

test('pickPrice: no Greek shop → cheapest delivered abroad, shipping included', () => {
  const r = pickPrice('42', answer([offer(20, 'RO', 'Y', 8), offer(22, 'DE', 'Y', 15)]));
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

test('shopName: logo before the Buy now link belongs to that offer', () => {
  const block = (shop, id) => `<div class="vendordetail vendorlogo"><img class="storeimage" title="${shop}" alt="${shop}" src="x.png" /></div>`
    + `<div class="pricedetails">€1</div><a rel="nofollow" href="/item/go?rank=1&source=I&h=a1&storeitemid=${id}" class="buylink">Buy now</a>`;
  const html = block('Crystal Lotus', '3902209') + block('Fantasy Shop', '2263975') + block('Tom &amp; Jerry&#039;s', '77');
  assert.equal(shopName(html, '3902209'), 'Crystal Lotus');
  assert.equal(shopName(html, '2263975'), 'Fantasy Shop');
  assert.equal(shopName(html, '77'), "Tom & Jerry's");
  assert.equal(shopName(html, '390220'), null); // no partial id match
  assert.equal(shopName('<a href="/item/go?storeitemid=5">Buy</a>', '5'), null);
  assert.equal(shopName(block('A', '1') + '<a href="?storeitemid=2">', '2'), null); // logo belongs to another offer
  assert.equal(shopName(null, '1'), null);
});

test('storeItemId', () => {
  assert.equal(storeItemId('https://boardgameprices.co.uk/item/go?source=A&storeitemid=7339025'), '7339025');
  assert.equal(storeItemId(null), null);
});
