// New (shop) price for a game, from the boardgameprices.eu API answer. Fixed rules only (no AI).
// Greek shops first; only when none has the game, shops abroad. Price = delivered to Greece (product + shipping).
// Order: Greek in stock → Greek → abroad in stock with known shipping → abroad in stock → abroad.

export const PRICE_API = 'https://boardgameprices.eu/api/info';

/** API url for one BGG id (prices in EUR, shipping to Greece). */
export function priceUrl(bggId) {
  return `${PRICE_API}?eid=${encodeURIComponent(bggId)}&currency=EUR&destination=GR&sitename=meeplewatch`;
}

/** The API answers with boardgameprices.co.uk links; only the .eu site lists EU (and Greek) shops. */
const toEu = (u) => (u ? String(u).split('?')[0].replace(/^https?:\/\/(www\.)?boardgameprices\.[a-z.]+/, 'https://boardgameprices.eu') : null);

/** Picks the price to show from the API answer. Always returns a row (price null = no shop). */
export function pickPrice(bggId, answer) {
  const items = (answer?.items || []).filter((it) => String(it.external_id) === String(bggId));
  const offers = items.flatMap((it) => (it.prices || []).map((p) => ({ p, page: toEu(it.url) })))
    .map(({ p, page }) => {
      const product = Number(p.product);
      const known = p.shipping_known === true && Number(p.price) >= product;
      return {
        price: known ? Number(p.price) : product,
        shipping: known ? Math.round((Number(p.price) - product) * 100) / 100 : null,
        country: p.country || null,
        in_stock: p.stock === 'Y',
        page,
        link: p.link || null,
      };
    })
    .filter((p) => p.price > 0);
  const cheapest = (list) => list.sort((a, b) => a.price - b.price)[0];
  const gr = offers.filter((p) => p.country === 'GR');
  const inStock = offers.filter((p) => p.in_stock);
  const best = cheapest(gr.filter((p) => p.in_stock)) || cheapest(gr)
    || cheapest(inStock.filter((p) => p.shipping != null)) || cheapest(inStock) || cheapest(offers);
  return {
    bgg_id: String(bggId),
    price: best ? Math.round(best.price * 100) / 100 : null,
    shipping: best?.shipping ?? null,
    country: best?.country ?? null,
    in_stock: best?.in_stock ?? null,
    url: best?.page ?? toEu(items[0]?.url),
    shop: null, // filled from the item page (shopName)
    shop_url: best?.link ?? null, // their redirect to the shop (their API terms ask to keep it)
    shops: offers.length,
    gr_shops: gr.length,
  };
}

/** storeitemid of a boardgameprices "go" link. */
export function storeItemId(link) {
  return String(link || '').match(/[?&]storeitemid=(\d+)/)?.[1] ?? null;
}

/**
 * Shop name for one offer, read from the game's boardgameprices.eu item page (the API has no names).
 * Each offer block starts with the shop logo <img class="storeimage" title="Shop"> and ends with its
 * "Buy now" link (…storeitemid=…). So: the last logo before the link, with no other offer's link in between.
 */
export function shopName(html, id) {
  if (!html || !id) return null;
  const at = html.search(new RegExp(`storeitemid=${id}(?!\\d)`));
  if (at < 0) return null;
  const before = html.slice(Math.max(0, at - 6000), at);
  const logos = [...before.matchAll(/<img[^>]*class="storeimage"[^>]*\btitle="([^"]+)"/g)];
  const m = logos.at(-1);
  if (!m || before.slice(m.index).includes('storeitemid=')) return null;
  return m[1].replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&amp;/g, '&').trim() || null;
}

/** How much cheaper the used price is (0.25 = 25% below new). null when unknown. */
export function saving(used, newPrice) {
  if (!(used > 0) || !(newPrice > 0)) return null;
  return 1 - used / newPrice;
}
