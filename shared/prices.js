// New (shop) price for a game, from the boardgameprices.eu API answer. Fixed rules only (no AI).
// Greek shops first; only when none has the game, shops abroad. Price = delivered to Greece (product + shipping).
// Order: Greek in stock → Greek → abroad in stock with known shipping → abroad in stock → abroad.

export const PRICE_API = 'https://boardgameprices.eu/api/info';

/** API url for one BGG id (prices in EUR, shipping to Greece). */
export function priceUrl(bggId) {
  return `${PRICE_API}?eid=${encodeURIComponent(bggId)}&currency=EUR&destination=GR&sitename=meeplewatch`;
}

/** Picks the price to show from the API answer. Always returns a row (price null = no shop). */
export function pickPrice(bggId, answer) {
  const items = (answer?.items || []).filter((it) => String(it.external_id) === String(bggId));
  const offers = items.flatMap((it) => it.prices || [])
    .map((p) => {
      const product = Number(p.product);
      const known = p.shipping_known === true && Number(p.price) >= product;
      return {
        price: known ? Number(p.price) : product,
        shipping: known ? Math.round((Number(p.price) - product) * 100) / 100 : null,
        country: p.country || null,
        in_stock: p.stock === 'Y',
      };
    })
    .filter((p) => p.price > 0);
  const cheapest = (list) => list.sort((a, b) => a.price - b.price)[0];
  const gr = offers.filter((p) => p.country === 'GR');
  const inStock = offers.filter((p) => p.in_stock);
  const best = cheapest(gr.filter((p) => p.in_stock)) || cheapest(gr)
    || cheapest(inStock.filter((p) => p.shipping != null)) || cheapest(inStock) || cheapest(offers);
  const url = items[0]?.url ? String(items[0].url).split('?')[0] : null;
  return {
    bgg_id: String(bggId),
    price: best ? Math.round(best.price * 100) / 100 : null,
    shipping: best?.shipping ?? null,
    country: best?.country ?? null,
    in_stock: best?.in_stock ?? null,
    url,
    shops: offers.length,
    gr_shops: gr.length,
  };
}

/** How much cheaper the used price is (0.25 = 25% below new). null when unknown. */
export function saving(used, newPrice) {
  if (!(used > 0) || !(newPrice > 0)) return null;
  return 1 - used / newPrice;
}
